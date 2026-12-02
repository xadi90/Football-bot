import React from 'react';

const PIPELINE_STEPS = [
  {
    index: '01',
    title: 'Authorized Screen Capture (MediaProjection)',
    file: 'ScreenCaptureService.kt',
    summary:
      'Requests explicit OS screen-sharing consent via MediaProjectionManager, creates a foreground service with mediaProjection type, and streams RGBA_8888 frames through VirtualDisplay and ImageReader.',
  },
  {
    index: '02',
    title: 'OpenCV Goalpost, Keeper & Ball Recognition',
    file: 'ScreenAnalyzer.kt',
    summary:
      'Runs HSV thresholding + Canny/HoughLinesP to locate the white crossbar, HSV saturation contours inside the goal ROI to track goalkeeper position and lateral velocity (vx), and HoughCircles to locate the penalty spot ball.',
  },
  {
    index: '03',
    title: 'Adaptive Open-Zone Selection & Curved Swipe',
    file: 'ScreenAnalyzer.kt · PenaltyAccessibilityService.kt',
    summary:
      'Scores 5 goal zones against the goalkeeper’s predicted 340ms future X position, builds a resolution-independent quadratic Bezier upward swipe path, and dispatches it via AccessibilityService.dispatchGesture.',
  },
  {
    index: '04',
    title: 'Strict HUD OCR Score Verification',
    file: 'ScoreVerifier.kt · BotController.kt',
    summary:
      'Waits for the shot animation to settle without re-firing, reads the game’s top HUD strip with ML Kit Text Recognition, and only increments verified totals when a real +100 point increase appears—automatically halting at 12,000.',
  },
];

export const ArchitectureView: React.FC = () => {
  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <h2 className="text-xl font-bold text-slate-100">
          System Architecture &amp; Android Build Guide
        </h2>
        <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
          Auto Penalty Bot is engineered around standard, authorized Android APIs—no root access, no memory tampering, and no hardcoded coordinate assumptions.
        </p>
      </div>

      {/* 4-Stage Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {PIPELINE_STEPS.map((step) => (
          <div
            key={step.index}
            className="rounded-2xl bg-[#0F172A] border border-slate-800 p-6 space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-emerald-400 font-semibold">{step.index}. Pipeline Stage</span>
              <span className="text-slate-400">{step.file}</span>
            </div>
            <h3 className="text-base font-semibold text-slate-100">{step.title}</h3>
            <p className="text-sm text-slate-400 leading-relaxed">{step.summary}</p>
          </div>
        ))}
      </div>

      {/* Build & Device Setup Instructions */}
      <div className="rounded-2xl bg-[#0F172A] border border-slate-800 p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-100">
          Building &amp; Running in Android Studio
        </h3>
        <ol className="space-y-3 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
          <li>
            Click <span className="text-emerald-400 font-medium">Download Android Project</span> in the top bar to export <code className="font-mono text-xs text-blue-300">AutoPenaltyBot-Android.zip</code> and extract it locally.
          </li>
          <li>
            Open the extracted folder in <span className="font-medium text-white">Android Studio Ladybug (2024.2+)</span> with JDK 17 and Android SDK 35 installed.
          </li>
          <li>
            Sync Gradle Kotlin DSL (<code className="font-mono text-xs text-blue-300">build.gradle.kts</code> + <code className="font-mono text-xs text-blue-300">libs.versions.toml</code>) to pull Jetpack Compose, OpenCV 4.9.0, and ML Kit Text Recognition.
          </li>
          <li>
            Deploy onto a physical Android 8.0+ (API 26+) device, grant <span className="font-medium text-white">Screen Capture (MediaProjection)</span> and enable <span className="font-medium text-white">Auto Penalty Bot Gesture Engine</span> in Android Accessibility Settings.
          </li>
          <li>
            Open your penalty shootout game, return or use quick switch, and press <span className="font-medium text-emerald-400">Start Bot</span>. The controller automatically stops once the verified HUD score reaches <span className="font-mono text-emerald-400">12,000</span>.
          </li>
        </ol>
      </div>
    </div>
  );
};
