package io.github.jorges15.marmita;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MealWidget extends AppWidgetProvider {
    private static final String REFRESH = "io.github.jorges15.marmita.REFRESH";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static boolean configured(Context context) {
        return prefs(context).contains("key");
    }

    static synchronized void configure(Context context, String key) {
        SharedPreferences.Editor edit = prefs(context).edit().clear();
        if (key != null) edit.putString("key", key);
        edit.apply();
        render(context, key == null ? "Toca para configurar" : "A atualizar…", "", false);
        if (key != null) context.sendBroadcast(refreshIntent(context));
    }

    private static Intent refreshIntent(Context context) {
        return new Intent(context, MealWidget.class).setAction(REFRESH);
    }

    @Override public void onDisabled(Context context) { configure(context, null); }

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!REFRESH.equals(action) && !AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)) {
            super.onReceive(context, intent);
            return;
        }
        PendingResult result = goAsync();
        worker.execute(() -> {
            try { refresh(context); }
            finally { result.finish(); }
        });
    }

    private static void refresh(Context context) {
        String server = ServerConfig.get(context);
        SharedPreferences p = prefs(context);
        String key = p.getString("key", null);
        if (key == null || server == null || !ServerConfig.widgetAllowed(server)) {
            render(context, "Toca para configurar", "Chave em Definições → Widget Android", false);
            return;
        }
        HttpURLConnection conn = null;
        try {
            conn = ServerTools.connect(server + "/api/widget");
            conn.setRequestProperty("Authorization", "Bearer " + key);
            int code = conn.getResponseCode();
            if (code == 401 || code == 403) {
                synchronized (MealWidget.class) {
                    if (key.equals(p.getString("key", null))) configure(context, null);
                }
                return;
            }
            if (code != 200) throw new java.io.IOException();
            JSONObject data = new JSONObject(ServerTools.read(conn));
            String date = data.getString("date");
            String label = date.substring(8, 10) + "/" + date.substring(5, 7);
            String time = new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date());
            String meals = ServerTools.meals(data);
            String stamp = label + " · " + time;
            synchronized (MealWidget.class) {
                if (!key.equals(p.getString("key", null)) || !server.equals(ServerConfig.get(context))) return;
                p.edit().putString("meals", meals).putString("stamp", stamp).apply();
                render(context, meals, stamp, true);
            }
        } catch (Exception e) {
            synchronized (MealWidget.class) {
                if (key.equals(p.getString("key", null)))
                    render(context, p.getString("meals", "Não foi possível obter as refeições"),
                            "Sem ligação · " + p.getString("stamp", "Tenta novamente"), true);
            }
        } finally { if (conn != null) conn.disconnect(); }
    }

    private static void render(Context context, String meals, String stamp, boolean ready) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.meal_widget);
        view.setTextViewText(R.id.widget_text, meals);
        view.setTextViewText(R.id.widget_stamp, stamp);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        Intent config = new Intent(context, WidgetActivity.class);
        view.setOnClickPendingIntent(R.id.widget_body, PendingIntent.getActivity(context, 1,
                ready ? new Intent(context, MainActivity.class) : config, flags));
        view.setOnClickPendingIntent(R.id.widget_config, PendingIntent.getActivity(context, 2, config, flags));
        view.setOnClickPendingIntent(R.id.widget_refresh, PendingIntent.getBroadcast(context, 3,
                refreshIntent(context), flags));
        AppWidgetManager.getInstance(context).updateAppWidget(new ComponentName(context, MealWidget.class), view);
    }
}
