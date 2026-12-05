package com.carriez.flutter_hbb

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import kotlin.math.roundToInt

private const val PULSE_DURATION_MS = 380L

/** Brief visual feedback at the physical screen coordinates used by the remote gesture. */
internal class SupportTouchPulse(private val service: AccessibilityService) {
    private val main = Handler(Looper.getMainLooper())
    private val windows = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val density = service.resources.displayMetrics.density
    private var current: View? = null
    private val expire = Runnable { clear() }

    fun show(x: Int, y: Int) {
        main.post {
            if (!hasSupportConsent() || InputService.ctx !== service) return@post
            clear()
            val size = (38 * density).roundToInt()
            val marker = View(service).apply {
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.argb(95, 41, 140, 255))
                    setStroke((2 * density).roundToInt(), Color.WHITE)
                }
                scaleX = 0.45f
                scaleY = 0.45f
            }
            val lp = WindowManager.LayoutParams(
                size, size, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.LEFT
                this.x = x - size / 2
                this.y = y - size / 2
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    setFitInsetsTypes(0)
                    layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
                title = "AutoReels remote touch"
            }
            try {
                windows.addView(marker, lp)
            } catch (_: WindowManager.BadTokenException) {
                return@post
            } catch (_: SecurityException) {
                return@post
            }
            current = marker
            main.postDelayed(expire, PULSE_DURATION_MS)
            marker.animate().scaleX(1f).scaleY(1f).alpha(0f).setDuration(PULSE_DURATION_MS).start()
        }
    }

    fun clear() {
        main.removeCallbacks(expire)
        val marker = current ?: return
        current = null
        marker.animate().cancel()
        try {
            // addView registers the window before the first layout attaches the View.
            windows.removeViewImmediate(marker)
        } catch (_: IllegalArgumentException) {
            // The system already removed this window during service teardown.
        }
    }
}
