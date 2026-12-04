# Android native integration

This directory carries the Android-specific source integration for the Capacitor project.
The complete Gradle project is generated from the exact Capacitor Android dependency during
`npm run android:init`. This avoids committing a partially generated Gradle project or a
wrapper binary that cannot be validated in this source-only environment.

The native print bridge is located at:

`app/src/main/java/ir/qasrqand/maktabmanagement/`

The initializer preserves these Java sources, generates the official Capacitor Android
project, installs the sources into the generated app, applies SDK compatibility settings,
and synchronizes the web assets and plugins.

Requirements: Node.js 22+, Java 21, Android SDK Platform 36, Android Build Tools 36.
