package io.github.jorges15.marmita;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Ecrã para escolher (ou mudar) o endereço do servidor da Marmita. */
public class ServerActivity extends Activity {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());

    private EditText urlField;
    private TextView status;
    private Button save;

    /** Endereço que falhou a verificação; um segundo toque em "Guardar" aceita-o na mesma. */
    private String unverified;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_server);

        urlField = findViewById(R.id.url);
        status = findViewById(R.id.status);
        save = findViewById(R.id.save);
        findViewById(R.id.check_updates).setOnClickListener(v ->
                startActivity(new Intent(this, UpdateActivity.class)));

        String current = ServerConfig.get(this);
        if (current != null) urlField.setText(current);

        save.setOnClickListener(v -> submit());
        urlField.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO) {
                submit();
                return true;
            }
            return false;
        });
    }

    private void submit() {
        if (!save.isEnabled()) return;
        String url = ServerConfig.normalize(urlField.getText().toString());
        if (url == null) {
            showStatus(getString(R.string.server_invalid));
            return;
        }
        urlField.setText(url);
        if (url.equals(unverified)) {
            open(url);
            return;
        }
        save.setEnabled(false);
        urlField.setEnabled(false);
        save.setText(R.string.server_checking);
        status.setVisibility(View.GONE);
        executor.execute(() -> {
            String error = check(url);
            main.post(() -> {
                if (isFinishing() || isDestroyed()) return;
                urlField.setEnabled(true);
                save.setEnabled(true);
                if (error == null) {
                    open(url);
                } else {
                    unverified = url;
                    save.setText(R.string.server_save_anyway);
                    showStatus(error);
                }
            });
        });
    }

    /** Pede /health ao servidor. Devolve null se responder como uma Marmita, ou a mensagem de erro. */
    private String check(String url) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url + "/health").openConnection();
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setInstanceFollowRedirects(false);
            int code = conn.getResponseCode();
            if (HealthCheck.matches(conn)) return null;
            return getString(R.string.server_not_marmita, url, code);
        } catch (Exception e) {
            String reason = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            return getString(R.string.server_unreachable, url, reason);
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void open(String url) {
        ServerConfig.set(this, url);
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        startActivity(intent);
        finish();
    }

    private void showStatus(String message) {
        status.setText(message);
        status.setVisibility(View.VISIBLE);
    }

    @Override
    protected void onDestroy() {
        executor.shutdownNow();
        super.onDestroy();
    }
}
