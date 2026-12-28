package com.rezwan.ottracker;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.view.HapticFeedbackConstants;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** No credentials leave Android. Only an OS-confirmed authentication can resolve verified=true. */
@CapacitorPlugin(name = "DeviceSecurity")
public class DeviceSecurityPlugin extends Plugin {
    private PluginCall activeCall;
    private CancellationSignal cancellation;

    // Native keyboard-tap feedback honors the user's Android vibration settings.
    // No PIN digits, password, or verification state are passed to this method.
    @PluginMethod
    public void tapFeedback(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().getWindow().getDecorView()
                        .performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                call.resolve();
            } catch (Exception ex) {
                call.reject("Haptic feedback unavailable.");
            }
        });
    }

    @PluginMethod
    public void verify(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (activeCall != null) {
                call.reject("Device verification is already in progress.", "BUSY");
                return;
            }
            KeyguardManager keyguard = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
            boolean secure = keyguard != null && (Build.VERSION.SDK_INT >= 23
                    ? keyguard.isDeviceSecure() : keyguard.isKeyguardSecure());
            if (!secure) {
                call.reject("Set a screen lock in Android Settings, then try again.", "NO_SCREEN_LOCK");
                return;
            }
            activeCall = call;
            try {
                if (Build.VERSION.SDK_INT >= 30) {
                    verifyModern(call);
                } else {
                    // Android 5–10: genuine system PIN/pattern/password confirmation.
                    Intent intent = keyguard.createConfirmDeviceCredentialIntent(
                            "OT TRACKER", "Verify your phone screen lock to set or reset your App PIN");
                    if (intent == null) {
                        finish(call, false, "Device verification unavailable.", "UNAVAILABLE");
                        return;
                    }
                    startActivityForResult(call, intent, "credentialResult");
                }
            } catch (Exception ex) {
                finish(call, false, "Device verification could not be started.", "UNAVAILABLE");
            }
        });
    }

    @android.annotation.TargetApi(30)
    private void verifyModern(PluginCall call) {
        cancellation = new CancellationSignal();
        BiometricPrompt prompt = new BiometricPrompt.Builder(getActivity())
                .setTitle("OT TRACKER • Device verification")
                .setSubtitle("Confirm your identity to set or reset your App PIN")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                .build();
        prompt.authenticate(cancellation, getActivity().getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        finish(call, true, null, null);
                    }
                    @Override
                    public void onAuthenticationError(int code, CharSequence message) {
                        finish(call, false, "Verification cancelled or unavailable. Try again.", "NOT_VERIFIED");
                    }
                    // Failed biometric attempts are handled by the Android system dialog.
                });
    }

    @ActivityCallback
    private void credentialResult(PluginCall call, ActivityResult result) {
        if (call == null || activeCall != call) return;
        if (result.getResultCode() == Activity.RESULT_OK) {
            finish(call, true, null, null);
        } else {
            finish(call, false, "Device verification cancelled.", "NOT_VERIFIED");
        }
    }

    private void finish(PluginCall call, boolean verified, String message, String code) {
        if (activeCall != call) return;
        activeCall = null;
        cancellation = null;
        if (verified) {
            JSObject result = new JSObject();
            result.put("verified", true);
            call.resolve(result);
        } else {
            call.reject(message, code);
        }
    }
}
