/*
  ecg_sender.ino — Vercel/Firestore পোর্টেবল ভার্সন
  ------------------------------------------------------------
  ESP8266 (NodeMCU) — AD8232 থেকে ECG ভ্যালু পড়ে, WiFi দিয়ে
  ইন্টারনেটে ডিপ্লয় করা FastAPI backend (Vercel, HTTPS) এর
  /api/data endpoint এ ব্যাচ আকারে পাঠায়।

  Wiring:
    AD8232 OUTPUT -> A0
    AD8232 3.3V   -> ESP8266 3.3V
    AD8232 GND    -> ESP8266 GND
    AD8232 SDN    -> ESP8266 D7 (GPIO13)  [শুধু HIGH রাখার জন্য, shutdown glitch এড়াতে]

  LO+/LO- এই ভার্সনে ইচ্ছাকৃতভাবে ব্যবহার করা হয়নি — extensive
  troubleshooting এ দেখা গেছে এই বোর্ডে LO+/LO- reading বোর্ডের
  নিজস্ব LED indicator এর সাথে না মেলা, তাই এটাকে অবিশ্বাস্য ধরা হয়েছে।
  শুধু OUTPUT সিগন্যাল ব্যবহার করা হচ্ছে, যেটা ভালো electrode contact এ
  নির্ভরযোগ্যভাবে কাজ করতে দেখা গেছে।

  Vercel/Firestore মাইগ্রেশন নোট:
    - HTTP এর বদলে HTTPS (Vercel প্লেইন HTTP নেয় না) — WiFiClientSecure
      + setInsecure() ব্যবহার হচ্ছে (সার্টিফিকেট validation স্কিপ,
      শিক্ষামূলক প্রোজেক্টের জন্য গ্রহণযোগ্য trade-off)।
    - SAMPLES_PER_BATCH প্রথমে 625 করা হয়েছিল Firestore free write quota
      বাঁচানোর জন্য, কিন্তু তাতে payload buffer (~25KB) + BearSSL TLS
      buffer একসাথে ESP8266-এর সীমিত RAM (~40-50KB usable) এ আর জায়গা
      পাচ্ছিল না — ফলে "connection failed" হচ্ছিল প্রতিবার। তাই এখন
      150-এ নামানো হয়েছে (payload ~6KB) এবং setBufferSizes() দিয়ে
      BearSSL-এর নিজের বাফারও ছোট করে দেওয়া হয়েছে। এর ফলে Firestore
      write দিনে ~৭২,০০০ হবে (ফ্রি কোটার (২০,০০০) বেশি, কিন্তু Blaze
      প্ল্যানে খরচ দিনে এক সেন্টেরও কম) — দেখো SETUP_GUIDE.md।
*/

#include <ESP8266WiFi.h>
#include <WiFiClientSecure.h>
#include <ESP8266HTTPClient.h>
#include "secrets.h"   // WIFI_SSID, WIFI_PASSWORD, SERVER_HOST

// ---------- Sensor config ----------
#define SENSORPIN A0
#define SDN_PIN   D7        // GPIO13 — shutdown pin, always HIGH রাখা হচ্ছে
#define SAMPLES_PER_BATCH 150   // ~1.2 সেকেন্ড/ব্যাচ @125Hz — ESP8266 RAM + TLS handshake এর জন্য যথেষ্ট ছোট
#define SAMPLE_DELAY_MS   8     // ~125Hz sample rate

// TLS session resumption: প্রথমবার ফুল handshake হবে, তারপর একই সার্ভারের
// সাথে পরের কানেকশনগুলো এই session ব্যবহার করে abbreviated (দ্রুত) handshake
// করবে — ESP8266-এর ধীর CPU-তে এটাই সবচেয়ে বড় speed win।
BearSSL::Session tlsSession;

// ---------- Endpoint ----------
const char* SERVER_PATH = "/api/data";

// URL fixed থাকে বলে প্রতি ব্যাচে নতুন String allocate না করে একবারই বানানো হচ্ছে
// (Arduino String বারবার allocate/free করলে heap fragment হয়)
char serverUrl[96];

struct Reading {
  unsigned long millisTs;
  int value;
};
Reading batch[SAMPLES_PER_BATCH];

// প্রতিটা reading serialize হলে "{"value":-1234,"millis":4294967295}," ধরনের ফরম্যাটে
// সর্বোচ্চ ~32 বাইট লাগে — safety margin সহ 40 বাইট/স্যাম্পল ধরে বাফার সাইজ করা হয়েছে
char payload[SAMPLES_PER_BATCH * 40 + 32];

void connectWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
    if (millis() - startAttempt > 15000) {
      Serial.println("\nWiFi connect timeout, retrying...");
      WiFi.disconnect();
      delay(200);
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
      startAttempt = millis();
    }
  }
  Serial.println();
  Serial.print("Connected! ESP8266 IP address: ");
  Serial.println(WiFi.localIP());
}

void buildPayload(char* out, size_t outSize) {
  size_t offset = 0;
  offset += snprintf(out + offset, outSize - offset, "{\"readings\":[");
  for (int i = 0; i < SAMPLES_PER_BATCH; i++) {
    offset += snprintf(out + offset, outSize - offset,
                        "{\"value\":%d,\"millis\":%lu}%s",
                        batch[i].value, batch[i].millisTs,
                        (i < SAMPLES_PER_BATCH - 1) ? "," : "");
  }
  snprintf(out + offset, outSize - offset, "]}");
}

void sendBatch() {
  buildPayload(payload, sizeof(payload));

  WiFiClientSecure client;
  client.setInsecure();  // সার্টিফিকেট validation স্কিপ (ESP8266-এ পূর্ণ root-CA store রাখা জটিল)
  client.setBufferSizes(2048, 1024);  // ডিফল্ট BearSSL বাফার (~32KB) অনেক বড়, ESP8266 RAM-এ চাপ ফেলে — ছোট করা হলো
  client.setSession(&tlsSession);  // আগের handshake-এর session থাকলে সেটা reuse করবে (দ্রুত reconnect)

  Serial.printf("Free heap before request: %u bytes\n", ESP.getFreeHeap());

  HTTPClient http;
  http.begin(client, serverUrl);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(20000);  // Vercel cold start + ESP8266-এর ধীর TLS handshake মিলিয়ে ৮ সেকেন্ড অনেক সময় কম পড়ে

  int httpCode = http.POST(payload);
  if (httpCode > 0) {
    Serial.printf("Sent batch -> HTTP %d\n", httpCode);
  } else {
    Serial.printf("POST failed: %s\n", http.errorToString(httpCode).c_str());
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(SENSORPIN, INPUT);

  pinMode(SDN_PIN, OUTPUT);
  digitalWrite(SDN_PIN, HIGH);  // চিপকে সবসময় active mode এ রাখা

  snprintf(serverUrl, sizeof(serverUrl), "https://%s%s", SERVER_HOST, SERVER_PATH);

  connectWiFi();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi disconnected, reconnecting...");
    connectWiFi();
  }

  for (int i = 0; i < SAMPLES_PER_BATCH; i++) {
    batch[i].value = analogRead(SENSORPIN);
    batch[i].millisTs = millis();
    delay(SAMPLE_DELAY_MS);
  }

  sendBatch();
}
