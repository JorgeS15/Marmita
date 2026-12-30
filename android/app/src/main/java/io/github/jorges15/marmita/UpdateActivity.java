package io.github.jorges15.marmita;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.TextView;
import androidx.core.content.FileProvider;

import java.io.File;
import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class UpdateActivity extends Activity {
    private static final long DAY = TimeUnit.DAYS.toMillis(1);
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean automatic;
    private PackageInfo installed;
    private TextView status;
    private Button action;
    private final Runnable timeout = this::leave;

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("updates", MODE_PRIVATE);
    }

    static boolean due(Context context) {
        SharedPreferences p = prefs(context);
        return p.getBoolean("enabled", true) && GithubRelease.checkDue(System.currentTimeMillis(),
                p.getLong("success", 0), p.getLong("last", 0));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_update);
        automatic = getIntent().getBooleanExtra("automatic", false);
        status = findViewById(R.id.update_status);
        action = findViewById(R.id.update_action);
        CheckBox daily = findViewById(R.id.daily);
        daily.setChecked(prefs(this).getBoolean("enabled", true));
        daily.setOnCheckedChangeListener((button, checked) ->
                prefs(this).edit().putBoolean("enabled", checked).apply());
        findViewById(R.id.update_close).setOnClickListener(v -> leave());
        findViewById(R.id.releases).setOnClickListener(v -> {
            ui.removeCallbacks(timeout);
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(GithubRelease.RELEASES)));
            } catch (android.content.ActivityNotFoundException e) {
                status.setText(GithubRelease.RELEASES);
            }
        });
        try {
            installed = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES);
        } catch (PackageManager.NameNotFoundException e) {
            leave();
            return;
        }
        ((TextView) findViewById(R.id.installed)).setText(getString(R.string.installed, installed.versionName));
        check();
    }

    private void check() {
        busy(R.string.checking);
        prefs(this).edit().putLong("last", System.currentTimeMillis()).apply();
        if (automatic) ui.postDelayed(timeout, 2500);
        worker.execute(() -> {
            try {
                GithubRelease release = GithubRelease.latest(code(installed));
                ui.post(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    ui.removeCallbacks(timeout);
                    prefs(this).edit().putLong("success", System.currentTimeMillis()).apply();
                    if (release == null) {
                        if (automatic) leave();
                        else retry(R.string.up_to_date);
                        return;
                    }
                    status.setText(getString(R.string.available, release.version));
                    button(R.string.update_now, () -> requestInstall(release));
                });
            } catch (Exception e) {
                ui.post(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (automatic) leave();
                    else retry(R.string.check_failed);
                });
            }
        });
    }

    private void requestInstall(GithubRelease release) {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            pending = release;
            status.setText(R.string.permission_needed);
            button(R.string.permission_button, () -> {
                try {
                    startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName())), 42);
                } catch (android.content.ActivityNotFoundException | SecurityException e) {
                    retry(R.string.install_failed);
                }
            });
            return;
        }
        busy(R.string.downloading);
        worker.execute(() -> {
            File apk = null;
            try {
                File dir = new File(getCacheDir(), "updates");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
                File[] old = dir.listFiles();
                if (old != null) for (File file : old) {
                    if (System.currentTimeMillis() - file.lastModified() > DAY) file.delete();
                }
                apk = File.createTempFile("marmita-", ".apk", dir);
                release.download(apk);
                PackageInfo candidate = getPackageManager().getPackageArchiveInfo(
                        apk.getAbsolutePath(), PackageManager.GET_SIGNATURES);
                if (candidate == null || !getPackageName().equals(candidate.packageName)
                        || !release.version.equals(candidate.versionName) || code(candidate) != release.code
                        || code(candidate) <= code(installed) || installed.signatures == null
                        || installed.signatures.length == 0
                        || !Arrays.equals(installed.signatures, candidate.signatures))
                    throw new SecurityException();
                File verified = apk;
                ui.post(() -> install(verified));
            } catch (Exception e) {
                if (apk != null) apk.delete();
                ui.post(() -> retry(e instanceof SecurityException ? R.string.wrong_apk : R.string.download_failed));
            }
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 42 && Build.VERSION.SDK_INT >= 26) {
            if (getPackageManager().canRequestPackageInstalls()) {
                status.setText(R.string.permission_granted);
                button(R.string.update_now, this::checkAfterPermission);
            } else retry(R.string.permission_needed);
        }
    }

    private GithubRelease pending;

    private void checkAfterPermission() {
        if (pending != null) requestInstall(pending);
        else check();
    }

    private static long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private void install(File apk) {
        if (isFinishing() || isDestroyed()) return;
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".updates", apk);
            startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            status.setText(R.string.installer_opened);
            button(R.string.install_again, () -> install(apk));
        } catch (IllegalArgumentException | android.content.ActivityNotFoundException | SecurityException e) {
            retry(R.string.install_failed);
        }
    }

    private void busy(int message) {
        status.setText(message);
        action.setVisibility(View.GONE);
        findViewById(R.id.update_progress).setVisibility(View.VISIBLE);
    }

    private void button(int label, Runnable task) {
        findViewById(R.id.update_progress).setVisibility(View.GONE);
        action.setText(label);
        action.setVisibility(View.VISIBLE);
        action.setOnClickListener(v -> task.run());
    }

    private void retry(int message) {
        if (isFinishing() || isDestroyed()) return;
        status.setText(message);
        button(R.string.check_again, this::check);
    }

    private void leave() {
        if (isFinishing() || isDestroyed()) return;
        ui.removeCallbacks(timeout);
        if (automatic) startActivity(new Intent(this, MainActivity.class).putExtra("skipCheck", true));
        finish();
    }

    @Override public void onBackPressed() { leave(); }

    @Override protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        worker.shutdownNow();
        super.onDestroy();
    }
}
