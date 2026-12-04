# Android app security plan

The current GitHub Pages/PWA build is a mobile-first web app. Browser JavaScript cannot reliably block screenshots or screen recording. Do not present web-only tricks as screenshot protection.

## Native Android requirement

When the Capacitor Android shell is generated, apply Android's secure-window flag in the native Activity:

```kotlin
import android.os.Bundle
import android.view.WindowManager
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )
        super.onCreate(savedInstanceState)
    }
}
```

This asks Android to block screenshots and non-secure display capture for that Activity and hide its preview in Recents on supported Android versions. Validate on real devices and supported OS versions. It cannot stop someone photographing the display with another device.

## Before real purchases

- Use Google Authentication through Supabase Auth.
- Store full book files/pages in private storage, never in public `js/books.js`.
- Verify payment on a trusted server/Edge Function before creating a purchase record.
- Apply database row-level security so a user can read only their own purchases.
- Serve book pages through short-lived authorized access, not public permanent URLs.
- Add a subtle per-account watermark to reader pages.
- Save reading progress and bookmarks against the authenticated user.
- Do not claim a purchase is complete until payment verification succeeds.

## Current status

The mobile-first app shell and installable PWA foundation are in place. Google login, payment, purchase ownership, private book delivery, and native Android screenshot protection are **not active yet**. The Capacitor configuration is a starting point; generate and test the native Android project before distributing an APK.
