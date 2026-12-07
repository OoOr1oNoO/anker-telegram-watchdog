#!/bin/bash
# Builds tvapp/btconnect.apk without Gradle: aapt2 (manifest only, no resources), javac, d8, apksigner.
# Needs JDK 17 and the Android SDK (build-tools 34, platform 28):
#   brew install openjdk@17 && brew install --cask android-commandlinetools
#   sdkmanager --sdk_root=/opt/homebrew/share/android-commandlinetools "build-tools;34.0.0" "platforms;android-28"
# Install on the TV: adb install -r tvapp/btconnect.apk (or from the VM, see HANDBOOK.md).
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}
SDK=${ANDROID_SDK:-/opt/homebrew/share/android-commandlinetools}
BT=$SDK/build-tools/34.0.0
JAR=$SDK/platforms/android-28/android.jar
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/classes"
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o "$OUT/base.apk"
"$JAVA_HOME/bin/javac" -source 8 -target 8 -Xlint:-options -cp "$JAR" -d "$OUT/classes" $(find src -name '*.java')
"$BT/d8" --min-api 21 --lib "$JAR" --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -q base.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
KEY=${BTCONNECT_KEY:-$HOME/.android/btconnect.jks}  # a key of its own: the same one for every update
if [ ! -f "$KEY" ]; then
  mkdir -p "$(dirname "$KEY")"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEY" -storepass btconnect -keypass btconnect -alias btconnect \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=BT Connect" >/dev/null
fi
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:btconnect --out btconnect.apk "$OUT/aligned.apk"
rm -rf "$OUT"
echo "built $(pwd)/btconnect.apk"
