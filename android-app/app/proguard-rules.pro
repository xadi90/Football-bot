# Keep OpenCV and ML Kit classes intact during R8 shrinking
-keep class org.opencv.** { *; }
-keep class com.google.mlkit.** { *; }
-dontwarn org.opencv.**
