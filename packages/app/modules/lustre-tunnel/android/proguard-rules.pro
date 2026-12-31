# The Go library finds these classes by name through JNI.
-keep class go.** { *; }
-keep class com.lustre.tailnet.** { *; }
-keep class * implements com.lustre.tailnet.Platform { *; }
