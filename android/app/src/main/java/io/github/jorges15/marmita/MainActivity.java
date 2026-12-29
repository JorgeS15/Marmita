package io.github.jorges15.marmita;

import android.content.Intent;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Abre a Marmita numa Trusted Web Activity, no endereço escolhido em {@link ServerActivity}.
 * Se ainda não houver endereço, abre primeiro o ecrã para o escolher.
 */
public class MainActivity extends LauncherActivity {

    @Override
    protected boolean shouldLaunchImmediately() {
        if (ServerConfig.get(this) == null) {
            startActivity(new Intent(this, ServerActivity.class));
        } else if (getIntent().getData() == null && !getIntent().getBooleanExtra("skipCheck", false)
                && UpdateActivity.due(this)) {
            startActivity(new Intent(this, UpdateActivity.class).putExtra("automatic", true));
        } else {
            return true;
        }
        finish();
        return false;
    }

    @Override
    protected Uri getLaunchingUrl() {
        String saved = ServerConfig.get(this);
        Uri base = Uri.parse(saved == null ? "https://localhost/" : saved + "/");
        // Um link para uma página do mesmo servidor (ex.: notificação) abre essa página.
        Uri data = getIntent() == null ? null : getIntent().getData();
        if (data != null && ServerConfig.sameOrigin(base, data)) return data;
        return base;
    }
}
