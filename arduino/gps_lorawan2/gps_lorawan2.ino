/*
 * Integrated GNSS + IMU + Audio + LoRaWAN (TTN) Sketch — no FRAM
 * + Feather M0 battery voltage on A7
 *
 * Sends a binary GPS+battery uplink to The Things Network every TX_INTERVAL_SEC.
 *
 * Serial CSV (debug):
 *   GPS,millis,fixType,siv,hAcc_m,lat,lon,speed_mps,heading_deg,vbat_V,year,month,day,hour,minute,second
 *
 * Uplink payload (12 bytes, big-endian):
 *   [0..3]  int32 lat * 1e7
 *   [4..7]  int32 lon * 1e7
 *   [8]     uint8  hAcc in meters (capped at 255)
 *   [9]     uint8  speed in 0.1 m/s units (capped at 255)
 *   [10]    uint8  ((fixType & 0x07) << 5) | (siv & 0x1F)
 *   [11]    uint8  battery voltage * 50  (decode: byte / 50.0 = volts)
 */

#include <Wire.h>
#include <SparkFun_u-blox_GNSS_v3.h>
#include <Adafruit_LSM6DSOX.h>

#include <SPI.h>
#include <lmic.h>
#include <hal/hal.h>

// ============================================================
// TTN OTAA Credentials
// ============================================================
static const u1_t PROGMEM APPEUI[8] = { 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 };
void os_getArtEui(u1_t* buf) { memcpy_P(buf, APPEUI, 8); }

static const u1_t PROGMEM DEVEUI[8] = { 0x8F, 0x76, 0x07, 0xD0, 0x7E, 0xD5, 0xB3, 0x70 };
void os_getDevEui(u1_t* buf) { memcpy_P(buf, DEVEUI, 8); }

static const u1_t PROGMEM APPKEY[16] = {
  0xF6, 0x9C, 0x0B, 0xF8, 0x0A, 0xAD, 0xD6, 0x39, 0xB3, 0xDD, 0xD1, 0xDE, 0x2D, 0xBD, 0x6D, 0xD2
};
void os_getDevKey(u1_t* buf) { memcpy_P(buf, APPKEY, 16); }

// ============================================================
// LMIC Pin Map -- Adafruit Feather M0 with RFM95
// ============================================================
const lmic_pinmap lmic_pins = {
  .nss            = 8,
  .rxtx           = LMIC_UNUSED_PIN,
  .rst            = 4,
  .dio            = {3, 6, LMIC_UNUSED_PIN},
  .rxtx_rx_active = 0,
  .rssi_cal       = 8,
  .spi_freq       = 8000000,
};

// ============================================================
// LoRa scheduling + watchdog
// ============================================================
#define TX_INTERVAL_SEC 60
static osjob_t  sendjob;
static uint8_t  lorabuf[12];     // <-- 12 bytes now (was 11)
static bool     joined         = false;
static bool     txInFlight     = false;
static uint32_t lastTxStartMs  = 0;
static uint32_t txCount        = 0;

// ============================================================
// Pin Definitions / I2C / Timing
// ============================================================
#define PAM8302_PIN       A0      // DAC -> PAM8302 audio input (per design report)
#define AMP_SHUTDOWN_PIN  5       // PAM8302 SD: LOW = enabled, HIGH = shutdown
#define VBAT_PIN          A7      // Feather M0 built-in battery divider
#define GPS_I2C_ADDR      0x42
#define IMU_I2C_ADDR      0x6A
#define SERIAL_BAUD       115200
#define GPS_READ_INTERVAL 1000
#define IMU_READ_INTERVAL 20
#define COMP_FILTER_ALPHA 0.98f

// ============================================================
// Global Objects + State
// ============================================================
SFE_UBLOX_GNSS    myGNSS;
Adafruit_LSM6DSOX lsm6dsox;

unsigned long lastGPSRead   = 0;
unsigned long lastIMURead   = 0;
unsigned long lastIMUMicros = 0;

bool    gnssConnected = false;
bool    imuConnected  = false;
uint8_t lastFixType   = 0;
bool    hadFix        = false;

float fusedRoll  = 0.0f;
float fusedPitch = 0.0f;
float fusedYaw   = 0.0f;

float   gnssLat      = 0.0f;
float   gnssLon      = 0.0f;
float   gnssSpeed    = 0.0f;
float   gnssHeading  = 0.0f;
float   gnssHAcc     = 9999.0f;
uint8_t gnssSIV      = 0;
uint8_t gnssFixType  = 0;

float   batteryVoltage = 0.0f;

// ============================================================
// Geofence (must match GEOFENCE_COORDS in dashboard constants.js)
// ============================================================
static const float GEOFENCE_LATS[] = { 42.44405f, 42.44405f, 42.44335f, 42.44335f };
static const float GEOFENCE_LONS[] = { -76.48315f, -76.48238f, -76.48238f, -76.48315f };
static const uint8_t GEOFENCE_NUM = 4;

#define WARNING_REPEAT_MS 10000  // re-alert every N ms while out of bounds

bool          wasInsideGeofence = true;
unsigned long lastWarningMs     = 0;

bool insideGeofence(float lat, float lon) {
  bool inside = false;
  for (uint8_t i = 0, j = GEOFENCE_NUM - 1; i < GEOFENCE_NUM; j = i++) {
    bool intersect = ((GEOFENCE_LATS[i] > lat) != (GEOFENCE_LATS[j] > lat)) &&
                     (lon < (GEOFENCE_LONS[j] - GEOFENCE_LONS[i]) *
                            (lat - GEOFENCE_LATS[i]) /
                            (GEOFENCE_LATS[j] - GEOFENCE_LATS[i]) +
                            GEOFENCE_LONS[i]);
    if (intersect) inside = !inside;
  }
  return inside;
}

// ============================================================
// Battery voltage reader (Feather M0 has 100k/100k divider on A7)
// ============================================================
float readBatteryVoltage() {
  // Average a few samples for a more stable reading
  const int N = 8;
  uint32_t sum = 0;
  for (int i = 0; i < N; i++) {
    sum += analogRead(VBAT_PIN);
  }
  float raw = sum / (float)N;

  // x2 for the divider, x3.3 for ref voltage, /1023 for 10-bit ADC
  return raw * 2.0f * 3.3f / 1023.0f;
}

// ============================================================
// Audio Helpers (DAC-driven sine wave -- much louder & cleaner
// than digitalWrite square waves on this hardware)
// ============================================================
static const uint8_t SINE_TABLE[64] = {
  128, 140, 153, 165, 177, 188, 199, 209,
  218, 226, 234, 240, 245, 250, 253, 255,
  255, 255, 253, 250, 245, 240, 234, 226,
  218, 209, 199, 188, 177, 165, 153, 140,
  128, 115, 102,  90,  78,  67,  56,  46,
   37,  29,  21,  15,  10,   5,   2,   0,
    0,   0,   2,   5,  10,  15,  21,  29,
   37,  46,  56,  67,  78,  90, 102, 115
};

void playTone(uint16_t freq, uint16_t durationMs) {
  const int samples = 64;
  int sampleDelay = (int)(1000000.0f / ((float)freq * samples));
  if (sampleDelay < 1) sampleDelay = 1;

  unsigned long endTime = millis() + durationMs;
  while (millis() < endTime) {
    for (int i = 0; i < samples; i++) {
      analogWrite(PAM8302_PIN, SINE_TABLE[i]);
      delayMicroseconds(sampleDelay);
    }
  }
  analogWrite(PAM8302_PIN, 128);   // idle at mid-rail to avoid pop
}

void beepFixAcquired() { playTone(1000, 200); delay(100); playTone(1500, 200); }
void beepFixLost()     { playTone(800, 100);  delay(50);  playTone(400, 200);  }
void beepStartup()     { playTone(523, 100);  delay(50);  playTone(659, 100);
                         delay(50);           playTone(784, 150); }

// Geofence alarms (5 kHz = peak SPL on this speaker, per measured sweep)
void beepOutOfBounds() {
  for (int i = 0; i < 3; i++) {
    playTone(5000, 200); delay(50);
    playTone(3500, 200); delay(50);
  }
}
void beepBackInBounds() { playTone(4000, 150); delay(50); playTone(5000, 250); }

// Continuous angry siren -- fires every GPS cycle (~1s) while out of bounds.
// 5 cycles of 80ms high/low = 800ms of sound, leaving ~200ms for LMIC tasks.
void beepWarning() {
  for (int i = 0; i < 5; i++) {
    playTone(5000, 80);
    playTone(3500, 80);
  }
}

// ============================================================
// Init: GNSS / IMU / Audio
// ============================================================
bool initGNSS() {
  for (int i = 0; i < 3; i++) {
    if (myGNSS.begin(Wire, GPS_I2C_ADDR)) {
      myGNSS.setI2COutput(COM_TYPE_UBX);
      myGNSS.setMeasurementRate(1000);
      myGNSS.setNavigationRate(1);
      myGNSS.setAutoPVT(true);
      myGNSS.getModuleInfo();
      return true;
    }
    delay(1000);
  }
  return false;
}

bool initIMU() {
  if (!lsm6dsox.begin_I2C(IMU_I2C_ADDR)) return false;
  lsm6dsox.setAccelRange(LSM6DS_ACCEL_RANGE_4_G);
  lsm6dsox.setAccelDataRate(LSM6DS_RATE_104_HZ);
  lsm6dsox.setGyroRange(LSM6DS_GYRO_RANGE_500_DPS);
  lsm6dsox.setGyroDataRate(LSM6DS_RATE_104_HZ);
  return true;
}

void initAudio() {
  pinMode(AMP_SHUTDOWN_PIN, OUTPUT);
  digitalWrite(AMP_SHUTDOWN_PIN, LOW);   // enable amp (per design report Chart 3)
  analogWriteResolution(8);              // 8-bit DAC samples (0-255)
  analogWrite(PAM8302_PIN, 128);         // idle at mid-rail
  beepStartup();
}

// ============================================================
// Complementary Filter
// ============================================================
void updateSensorFusion(float ax, float ay, float az,
                        float gx, float gy, float gz, float dt) {
  float accelRoll  = atan2(ay, az) * 180.0f / PI;
  float accelPitch = atan2(-ax, sqrt(ay * ay + az * az)) * 180.0f / PI;
  float gyroRollRate  = gx * 180.0f / PI;
  float gyroPitchRate = gy * 180.0f / PI;
  float gyroYawRate   = gz * 180.0f / PI;

  fusedRoll  = COMP_FILTER_ALPHA * (fusedRoll  + gyroRollRate  * dt) +
               (1.0f - COMP_FILTER_ALPHA) * accelRoll;
  fusedPitch = COMP_FILTER_ALPHA * (fusedPitch + gyroPitchRate * dt) +
               (1.0f - COMP_FILTER_ALPHA) * accelPitch;
  fusedYaw  += gyroYawRate * dt;
  if (fusedYaw < 0.0f)    fusedYaw += 360.0f;
  if (fusedYaw >= 360.0f) fusedYaw -= 360.0f;
}

// ============================================================
// GPS CSV Output (now with VBAT)
// ============================================================
void printGPSCSV() {
  Serial.print("GPS,");
  Serial.print(millis());     Serial.print(',');
  Serial.print(gnssFixType);  Serial.print(',');
  Serial.print(gnssSIV);      Serial.print(',');
  Serial.print(gnssHAcc, 2);  Serial.print(',');

  if (gnssFixType >= 2) {
    Serial.print(gnssLat, 7);     Serial.print(',');
    Serial.print(gnssLon, 7);     Serial.print(',');
    Serial.print(gnssSpeed, 3);   Serial.print(',');
    Serial.print(gnssHeading, 2);
  } else {
    Serial.print(','); Serial.print(','); Serial.print(',');
  }

  Serial.print(',');
  Serial.print(batteryVoltage, 3);  // <-- new VBAT field
  Serial.print(',');
  Serial.print(myGNSS.getYear());   Serial.print(',');
  Serial.print(myGNSS.getMonth());  Serial.print(',');
  Serial.print(myGNSS.getDay());    Serial.print(',');
  Serial.print(myGNSS.getHour());   Serial.print(',');
  Serial.print(myGNSS.getMinute()); Serial.print(',');
  Serial.println(myGNSS.getSecond());
}

// ============================================================
// LoRa: build payload + scheduler
// ============================================================
void buildLoraPayload() {
  // Refresh battery reading right before transmit
  batteryVoltage = readBatteryVoltage();

  int32_t latI = (int32_t)(gnssLat * 1e7);
  int32_t lonI = (int32_t)(gnssLon * 1e7);

  float spdDm   = gnssSpeed * 10.0f;
  uint8_t spdB  = spdDm > 254.0f ? 255 : (uint8_t)spdDm;
  uint8_t accB  = gnssHAcc > 254.0f ? 255 : (uint8_t)gnssHAcc;
  uint8_t fxSiv = ((gnssFixType & 0x07) << 5) | (gnssSIV & 0x1F);

  // Battery: scale by 50 -> 0..5.10V range, 0.02V resolution
  float vbScaled = batteryVoltage * 50.0f;
  if (vbScaled < 0.0f)   vbScaled = 0.0f;
  if (vbScaled > 255.0f) vbScaled = 255.0f;
  uint8_t vbB = (uint8_t)vbScaled;

  lorabuf[0]  = (latI >> 24) & 0xFF;
  lorabuf[1]  = (latI >> 16) & 0xFF;
  lorabuf[2]  = (latI >>  8) & 0xFF;
  lorabuf[3]  =  latI        & 0xFF;
  lorabuf[4]  = (lonI >> 24) & 0xFF;
  lorabuf[5]  = (lonI >> 16) & 0xFF;
  lorabuf[6]  = (lonI >>  8) & 0xFF;
  lorabuf[7]  =  lonI        & 0xFF;
  lorabuf[8]  = accB;
  lorabuf[9]  = spdB;
  lorabuf[10] = fxSiv;
  lorabuf[11] = vbB;
}

void do_send(osjob_t* j) {
  if (LMIC.opmode & OP_TXRXPEND) {
    Serial.println(F("[LoRa] TX/RX pending, retry in 5s"));
    os_setTimedCallback(&sendjob, os_getTime() + sec2osticks(5), do_send);
    return;
  }

  buildLoraPayload();
  LMIC_setTxData2(1, lorabuf, sizeof(lorabuf), 0);

  txInFlight    = true;
  lastTxStartMs = millis();
  txCount++;

  Serial.print(F("[LoRa] queued uplink #"));
  Serial.print(txCount);
  Serial.print(F(" fix="));   Serial.print(gnssFixType);
  Serial.print(F(" siv="));   Serial.print(gnssSIV);
  Serial.print(F(" lat="));   Serial.print(gnssLat, 6);
  Serial.print(F(" lon="));   Serial.print(gnssLon, 6);
  Serial.print(F(" vbat=")); Serial.print(batteryVoltage, 3);
  Serial.println(F("V"));
}

// ============================================================
// LoRa: event handler
// ============================================================
void onEvent(ev_t ev) {
  Serial.print(F("[LoRa] t="));
  Serial.print(millis());
  Serial.print(F(" "));
  switch (ev) {
    case EV_JOINING:        Serial.println(F("EV_JOINING")); break;
    case EV_JOINED:
      Serial.println(F("EV_JOINED"));
      LMIC_setLinkCheckMode(0);
      joined = true;
      os_setTimedCallback(&sendjob, os_getTime() + sec2osticks(5), do_send);
      break;
    case EV_JOIN_FAILED:    Serial.println(F("EV_JOIN_FAILED")); break;
    case EV_REJOIN_FAILED:  Serial.println(F("EV_REJOIN_FAILED")); break;
    case EV_TXSTART:        Serial.println(F("EV_TXSTART")); break;
    case EV_TXCOMPLETE:
      Serial.print(F("EV_TXCOMPLETE"));
      if (LMIC.txrxFlags & TXRX_ACK)  Serial.print(F(" (ACK)"));
      if (LMIC.txrxFlags & TXRX_NACK) Serial.print(F(" (NACK)"));
      if (LMIC.dataLen) {
        Serial.print(F(" downlink:"));
        Serial.print(LMIC.dataLen);
        Serial.print(F("B"));
      }
      Serial.println();
      txInFlight = false;
      os_setTimedCallback(&sendjob,
                          os_getTime() + sec2osticks(TX_INTERVAL_SEC),
                          do_send);
      break;
    case EV_RXCOMPLETE:     Serial.println(F("EV_RXCOMPLETE")); break;
    case EV_LINK_DEAD:      Serial.println(F("EV_LINK_DEAD")); break;
    case EV_LINK_ALIVE:     Serial.println(F("EV_LINK_ALIVE")); break;
    case EV_LOST_TSYNC:     Serial.println(F("EV_LOST_TSYNC")); break;
    case EV_RESET:          Serial.println(F("EV_RESET")); break;
    default:
      Serial.print(F("event "));
      Serial.println((unsigned)ev);
      break;
  }
}

// ============================================================
// LoRa watchdog: catches stuck TX (typically DIO1 not wired)
// ============================================================
void loraWatchdog() {
  if (txInFlight && (millis() - lastTxStartMs > 30000UL)) {
    Serial.println(F("[LoRa] WATCHDOG: TX stuck >30s, no EV_TXCOMPLETE"));
    Serial.println(F("[LoRa]   --> usually means DIO1 is not wired"));
    Serial.println(F("[LoRa]   --> forcing reschedule"));
    txInFlight = false;
    LMIC_clrTxData();
    os_setTimedCallback(&sendjob,
                        os_getTime() + sec2osticks(TX_INTERVAL_SEC),
                        do_send);
  }
}

// ============================================================
// Setup
// ============================================================
void setup() {
  Serial.begin(SERIAL_BAUD);
  {
    unsigned long t0 = millis();
    while (!Serial && (millis() - t0 < 2000)) {}
  }
  delay(200);

  Serial.println(F("=== GPS + LoRaWAN starting ==="));

  // Battery pin (analogRead works without explicit pinMode, but be explicit)
  pinMode(VBAT_PIN, INPUT);
  batteryVoltage = readBatteryVoltage();
  Serial.print(F("Battery: ")); Serial.print(batteryVoltage, 3); Serial.println(F(" V"));

  Wire.begin();
  Wire.setClock(100000);

  gnssConnected = initGNSS();
  imuConnected  = initIMU();
  initAudio();

  Serial.print(F("GNSS: ")); Serial.println(gnssConnected ? F("OK") : F("FAIL"));
  Serial.print(F("IMU:  ")); Serial.println(imuConnected  ? F("OK") : F("FAIL"));

  if (!gnssConnected && !imuConnected) {
    Serial.println(F("No sensors detected, halting."));
    while (1) delay(1000);
  }

  lastIMUMicros = micros();
  lastGPSRead   = millis();
  lastIMURead   = millis();

  Serial.println(F("[LoRa] os_init"));
  os_init();
  LMIC_reset();
  LMIC_selectSubBand(1);
  LMIC_setAdrMode(0);
  LMIC_setLinkCheckMode(0);
  LMIC_setDrTxpow(DR_SF7, 14);
  LMIC_setClockError(MAX_CLOCK_ERROR * 30 / 100);
  LMIC_startJoining();
  Serial.println(F("[LoRa] join started"));
}

// ============================================================
// Loop
// ============================================================
void loop() {
  unsigned long now = millis();

  // IMU read at ~50 Hz
  if (imuConnected && (now - lastIMURead >= IMU_READ_INTERVAL)) {
    lastIMURead = now;
    unsigned long nowMicros = micros();
    float dt = (nowMicros - lastIMUMicros) / 1000000.0f;
    lastIMUMicros = nowMicros;
    if (dt > 0.1f) dt = 0.02f;

    sensors_event_t accel, gyro, temp;
    lsm6dsox.getEvent(&accel, &gyro, &temp);
    updateSensorFusion(accel.acceleration.x, accel.acceleration.y, accel.acceleration.z,
                       gyro.gyro.x, gyro.gyro.y, gyro.gyro.z, dt);
  }

  // GNSS read at 1 Hz (also refresh battery voltage here for the CSV)
  if (gnssConnected && (now - lastGPSRead >= GPS_READ_INTERVAL)) {
    lastGPSRead = now;
    if (myGNSS.getPVT()) {
      gnssFixType = myGNSS.getFixType();
      gnssSIV     = myGNSS.getSIV();
      gnssHAcc    = myGNSS.getHorizontalAccEst() / 1000.0f;

      if (gnssFixType >= 2) {
        gnssLat     = myGNSS.getLatitude()  / 1e7;
        gnssLon     = myGNSS.getLongitude() / 1e7;
        gnssSpeed   = myGNSS.getGroundSpeed() / 1000.0f;
        gnssHeading = myGNSS.getHeading()     / 1e5;
      }

      // Update battery for CSV display (cheap, ~1ms)
      batteryVoltage = readBatteryVoltage();

      if (gnssFixType >= 3 && lastFixType < 3) {
        if (!(LMIC.opmode & OP_TXRXPEND)) beepFixAcquired();
        hadFix = true;
      } else if (gnssFixType < 3 && lastFixType >= 3 && hadFix) {
        if (!(LMIC.opmode & OP_TXRXPEND)) beepFixLost();
      }
      lastFixType = gnssFixType;

      // Geofence check (only with valid fix and no LoRa TX in progress)
      if (gnssFixType >= 2 && !(LMIC.opmode & OP_TXRXPEND)) {
        bool inside = insideGeofence(gnssLat, gnssLon);
        if (wasInsideGeofence && !inside) {
          Serial.println(F("[FENCE] OUT OF BOUNDS"));
          beepOutOfBounds();
        } else if (!wasInsideGeofence && inside) {
          Serial.println(F("[FENCE] back inside"));
          beepBackInBounds();
        } else if (!inside) {
          // Continuous siren every GPS cycle (~1s) while out of bounds
          beepWarning();
        }
        wasInsideGeofence = inside;
      }

      printGPSCSV();
    }
  }

  loraWatchdog();
  os_runloop_once();
}
