package io.github.jorges15.marmita;

import android.app.Activity;
import android.os.Bundle;
import android.widget.EditText;
import android.widget.TextView;

public class WidgetActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_widget);
        TextView status = findViewById(R.id.widget_status);
        EditText token = findViewById(R.id.widget_key);
        String server = ServerConfig.get(this);
        status.setText(server == null ? "Configura primeiro o servidor na Marmita." :
                server + (MealWidget.configured(this) ? "\nChave guardada neste dispositivo." : ""));
        findViewById(R.id.widget_save).setOnClickListener(v -> {
            String key = token.getText().toString().trim();
            if (!ServerConfig.widgetAllowed(server) || !server.equals(ServerConfig.get(this))) {
                status.setText("Confirma o servidor da app. Usa HTTPS para proteger a chave.");
            } else if (!key.matches("[A-Za-z0-9_-]{32}")) {
                status.setText("Copia a chave completa nas Definições da Marmita.");
            } else {
                MealWidget.configure(this, key);
                token.setText("");
                status.setText("Chave guardada para " + server + ". Confirma as refeições no widget.");
            }
        });
        findViewById(R.id.widget_forget).setOnClickListener(v -> {
            MealWidget.configure(this, null);
            token.setText("");
            status.setText("Chave e refeições apagadas deste dispositivo.");
        });
    }
}
