/*
 * Tremor sensor node - ESP32 + MPU6050
 * ------------------------------------
 * Samples 512 readings per axis at 200 Hz (2.56 s of vibration), removes the
 * DC offset, and POSTs one JSON window to /api/ingest every 20 seconds.
 *
 * Wiring (MPU6050 -> ESP32):
 *   VCC -> 3V3      (3.3 V only, 5 V destroys the board)
 *   GND -> GND
 *   SDA -> GPIO 21
 *   SCL -> GPIO 22
 *   AD0 -> GND      (I2C address 0x68)
 *   INT -> not connected
 *
 * Board support: install "esp32" in Arduino IDE, board "ESP32 Dev Module".
 * No external libraries beyond Wire, WiFi and HTTPClient.
 *
 * Mounting: bolt or epoxy the board to a stiff member of the structure, not to
 * a panel that rattles. Ask the owner for written permission before you attach
 * anything to a structure you do not own.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <math.h>

// ---------------------------------------------------------------- settings
const char* WIFI_SSID     = "YOUR_WIFI";
const char* WIFI_PASSWORD = "YOUR_PASSWORD";

const char* INGEST_URL    = "https://your-site.netlify.app/api/ingest";
const char* STRUCTURE_ID  = "a-01-esil-footbridge";
const char* API_KEY       = "tk_xxxxxxxxxxxxxxxx";

const int   MPU_ADDR      = 0x68;
const int   SAMPLE_RATE   = 200;    // Hz
const int   WINDOW        = 512;    // samples per axis per window
const unsigned long SEND_EVERY_MS = 20000UL;

// ---------------------------------------------------------------- sensor
float ax[WINDOW], ay[WINDOW], az[WINDOW];

void mpuInit() {
  Wire.begin(21, 22);
  Wire.setClock(400000);
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x6B);          // PWR_MGMT_1
  Wire.write(0x00);          // wake up
  Wire.endTransmission(true);
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x1C);          // ACCEL_CONFIG
  Wire.write(0x00);          // +/- 2 g, 16384 LSB/g
  Wire.endTransmission(true);
  delay(50);
}

bool readRaw(int16_t &rx, int16_t &ry, int16_t &rz) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);                       // ACCEL_XOUT_H
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU_ADDR, 6) != 6) return false;
  rx = (Wire.read() << 8) | Wire.read();
  ry = (Wire.read() << 8) | Wire.read();
  rz = (Wire.read() << 8) | Wire.read();
  return true;
}

/** Fill one window at a fixed rate, removing the per-window mean. */
bool captureWindow() {
  const unsigned long periodUs = 1000000UL / SAMPLE_RATE;
  int16_t rx, ry, rz;
  for (int i = 0; i < WINDOW; i++) {
    unsigned long t0 = micros();
    if (!readRaw(rx, ry, rz)) return false;
    ax[i] = rx / 16384.0f;
    ay[i] = ry / 16384.0f;
    az[i] = rz / 16384.0f;
    while (micros() - t0 < periodUs) { /* hold the sample rate */ }
  }
  // DC removal: gravity and mounting tilt are not vibration
  float mx = 0, my = 0, mz = 0;
  for (int i = 0; i < WINDOW; i++) { mx += ax[i]; my += ay[i]; mz += az[i]; }
  mx /= WINDOW; my /= WINDOW; mz /= WINDOW;
  for (int i = 0; i < WINDOW; i++) { ax[i] -= mx; ay[i] -= my; az[i] -= mz; }
  return true;
}

// ---------------------------------------------------------------- upload
void appendAxis(String &body, const char* name, float* data) {
  body += "\"";
  body += name;
  body += "\":[";
  for (int i = 0; i < WINDOW; i++) {
    if (i) body += ',';
    body += String(data[i], 4);
  }
  body += "]";
}

bool postWindow() {
  String body;
  body.reserve(WINDOW * 3 * 8 + 128);
  body += "{\"structure\":\"";
  body += STRUCTURE_ID;
  body += "\",\"sample_rate\":";
  body += SAMPLE_RATE;
  body += ",\"axes\":{";
  appendAxis(body, "x", ax);
  body += ",";
  appendAxis(body, "y", ay);
  body += ",";
  appendAxis(body, "z", az);
  body += "}}";

  HTTPClient http;
  http.begin(INGEST_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", API_KEY);
  http.setTimeout(15000);
  int code = http.POST(body);
  String response = http.getString();
  http.end();
  Serial.printf("POST %d %s\n", code, response.substring(0, 160).c_str());
  return code >= 200 && code < 300;
}

// ---------------------------------------------------------------- main
void setup() {
  Serial.begin(115200);
  delay(300);
  mpuInit();
  Serial.println("Tremor node starting");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print('.'); }
  Serial.printf("\nWiFi up, IP %s\n", WiFi.localIP().toString().c_str());
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(2000);
    return;
  }
  if (!captureWindow()) {
    Serial.println("sensor read failed, retrying");
    delay(1000);
    return;
  }
  if (!postWindow()) {
    Serial.println("upload failed, will try the next window");
  }
  delay(SEND_EVERY_MS);
}
