package com.ceewaladai.app;

import android.os.CancellationSignal;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/**
 * Native "Sign in with Google" for the app. Google does not allow its sign-in popup inside a
 * WebView, so the web button calls this plugin instead. It shows Android's own Google account
 * sheet (Credential Manager) and returns a Google ID token issued for our Web client id; the
 * server (/api/google-auth) verifies that token with Google before logging the student in.
 *
 * JS: GoogleAuth.signIn({ serverClientId }) → { idToken, email, name, picture }
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    @PluginMethod
    public void signIn(PluginCall call) {
        String serverClientId = call.getString("serverClientId", "");
        if (serverClientId == null || serverClientId.trim().isEmpty()) {
            call.reject("Google sign-in is not set up yet", "NOT_CONFIGURED");
            return;
        }

        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(serverClientId.trim()).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(option)
            .build();

        CredentialManager manager = CredentialManager.create(getContext());
        manager.getCredentialAsync(
            getActivity(),
            request,
            new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    Credential credential = response.getCredential();
                    if (credential instanceof CustomCredential
                        && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        try {
                            GoogleIdTokenCredential google = GoogleIdTokenCredential.createFrom(credential.getData());
                            JSObject result = new JSObject();
                            result.put("idToken", google.getIdToken());
                            result.put("email", google.getId());
                            result.put("name", google.getDisplayName());
                            result.put("picture", google.getProfilePictureUri() != null ? google.getProfilePictureUri().toString() : "");
                            call.resolve(result);
                        } catch (Exception e) {
                            call.reject("Couldn't read your Google account. Please try again.", "BAD_CREDENTIAL", e);
                        }
                    } else {
                        call.reject("Unexpected sign-in result. Please try again.", "BAD_CREDENTIAL");
                    }
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    String msg = String.valueOf(e.getMessage());
                    android.util.Log.e("GoogleAuth", "Sign-in failed: " + e.getType() + " / " + msg, e);
                    // Google reports a missing/wrong Android OAuth client (package + SHA-1) as a "cancel"
                    // with "[16] Account reauth failed" — show it instead of failing silently.
                    if (msg.contains("[16]") || msg.toLowerCase().contains("reauth") || msg.contains("[10]")) {
                        call.reject("Google sign-in isn't set up for this app yet. Please use email login, or try again later.", "NOT_CONFIGURED", e);
                    } else if (e instanceof GetCredentialCancellationException) {
                        call.reject("Google sign-in was cancelled", "CANCELLED");
                    } else if (e instanceof NoCredentialException) {
                        call.reject("No Google account found on this phone. Add one in Settings → Accounts.", "NO_ACCOUNT");
                    } else {
                        call.reject("Google sign-in failed: " + e.getMessage(), "FAILED", e);
                    }
                }
            }
        );
    }
}
