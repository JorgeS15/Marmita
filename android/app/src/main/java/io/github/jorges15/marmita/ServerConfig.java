package io.github.jorges15.marmita;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;


/** Endereço do servidor da Marmita, guardado no dispositivo. */
final class ServerConfig {
    private static final String PREFS = "marmita";
    private static final String KEY_URL = "server_url";

    private ServerConfig() {}

    /** Endereço guardado (ex.: "https://marmita.exemplo.pt"), ou null se ainda não foi escolhido. */
    static String get(Context context) {
        return prefs(context).getString(KEY_URL, null);
    }

    static void set(Context context, String url) {
        if (!url.equals(get(context))) MealWidget.configure(context, null);
        prefs(context).edit().putString(KEY_URL, url).apply();
    }

    static boolean widgetAllowed(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        return "https".equals(uri.getScheme()) || "127.0.0.1".equals(uri.getHost())
                || "localhost".equals(uri.getHost());
    }

    /**
     * Normaliza o que foi escrito: acrescenta https:// se faltar o esquema e
     * fica só com esquema, host, porta e caminho (sem "/" no fim).
     * Devolve null se o endereço não for válido.
     */
    static String normalize(String input) {
        if (input == null) return null;
        String text = input.trim();
        if (text.isEmpty()) return null;
        if (!text.contains("://")) text = "https://" + text;
        Uri uri = Uri.parse(text);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (!scheme.equals("https") && !scheme.equals("http")) return null;
        String host = uri.getHost();
        if (host == null || host.isEmpty() || host.contains(" ")) return null;
        StringBuilder out = new StringBuilder(scheme).append("://").append(host.toLowerCase());
        if (uri.getPort() != -1) out.append(':').append(uri.getPort());
        String path = uri.getPath();
        if (path != null) {
            while (path.endsWith("/")) path = path.substring(0, path.length() - 1);
            out.append(path);
        }
        return out.toString();
    }

    /** O endereço guardado e o link recebido são do mesmo servidor (esquema, host e porta)? */
    static boolean sameOrigin(Uri a, Uri b) {
        return a.getScheme() != null && a.getScheme().equalsIgnoreCase(b.getScheme())
                && a.getHost() != null && a.getHost().equalsIgnoreCase(b.getHost())
                && port(a) == port(b);
    }

    private static int port(Uri uri) {
        if (uri.getPort() != -1) return uri.getPort();
        return "http".equalsIgnoreCase(uri.getScheme()) ? 80 : 443;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
