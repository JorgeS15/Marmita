package io.github.jorges15.marmita;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

final class ServerTools {
    private ServerTools() {}

    static HttpURLConnection connect(String address) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(address).openConnection();
        conn.setConnectTimeout(2500);
        conn.setReadTimeout(3000);
        conn.setUseCaches(false);
        conn.setInstanceFollowRedirects(false);
        return conn;
    }

    static String read(HttpURLConnection conn) throws IOException {
        try (InputStream input = conn.getInputStream();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int n;
            while ((n = input.read(buffer)) != -1) {
                if (output.size() + n > 262144) throw new IOException();
                output.write(buffer, 0, n);
            }
            return output.toString(StandardCharsets.UTF_8.name());
        }
    }

    static boolean linked(JSONArray statements, String pkg, String fingerprint) throws Exception {
        for (int i = 0; i < statements.length(); i++) {
            JSONObject item = statements.getJSONObject(i);
            JSONObject target = item.optJSONObject("target");
            if (target == null || !"android_app".equals(target.optString("namespace"))
                    || !pkg.equals(target.optString("package_name"))) continue;
            JSONArray relations = item.optJSONArray("relation");
            JSONArray certs = target.optJSONArray("sha256_cert_fingerprints");
            if (relations == null || certs == null) continue;
            for (int r = 0; r < relations.length(); r++) {
                if (!"delegate_permission/common.handle_all_urls".equals(relations.optString(r))) continue;
                for (int c = 0; c < certs.length(); c++)
                    if (fingerprint.equalsIgnoreCase(certs.optString(c))) return true;
            }
        }
        return false;
    }

    static String diagnose(String address, String pkg, byte[] signature) {
        StringBuilder text = new StringBuilder();
        long start = System.nanoTime();
        try {
            URL url = new URL(address);
            boolean https = "https".equals(url.getProtocol());
            HttpURLConnection health = connect(address + "/health");
            try {
                int status = health.getResponseCode();
                text.append(https ? "HTTPS · Certificado TLS aceite" : "HTTP · Ligação sem encriptação");
                text.append("\nServidor · HTTP ").append(status).append(" · ")
                        .append((System.nanoTime() - start) / 1000000).append(" ms");
                if (!HealthCheck.matches(health)) {
                    return text + (status >= 300 && status < 400
                            ? "\nRedirecionamento. Usa o endereço final do servidor."
                            : "\nResposta inesperada em /health. Confirma o endereço e a versão do servidor.");
                }
            } finally { health.disconnect(); }
            text.append("\nMarmita · Servidor identificado");
            if (!https) return text + "\nEcrã inteiro e widget · Usa HTTPS.";
            StringBuilder fp = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(signature)) {
                if (fp.length() > 0) fp.append(':');
                fp.append(String.format(Locale.ROOT, "%02X", b & 255));
            }
            HttpURLConnection links = connect(new URL(url, "/.well-known/assetlinks.json").toString());
            try {
                int status = links.getResponseCode();
                if (status != 200) return text + "\nAssociação Android · HTTP " + status + " em assetlinks.json.";
                if (!"application/json".equalsIgnoreCase(links.getContentType() == null ? "" :
                        links.getContentType().split(";")[0].trim()))
                    return text + "\nAssociação Android · O servidor deve devolver application/json.";
                boolean ok = linked(new JSONArray(read(links)), pkg, fp.toString());
                return text + (ok ? "\nEcrã inteiro · Pacote e assinatura reconhecidos pelo servidor."
                        : "\nEcrã inteiro · Verifica ANDROID_CERT_SHA256 e o pacote em assetlinks.json.");
            } finally { links.disconnect(); }
        } catch (java.net.UnknownHostException e) {
            return text + "\nDNS · Não foi possível encontrar o servidor. Confirma o nome e a rede.";
        } catch (javax.net.ssl.SSLException e) {
            return text + "\nHTTPS · Falha de TLS. Confirma o certificado, o domínio e a data.";
        } catch (java.net.SocketTimeoutException e) {
            return text + "\nTempo de espera esgotado. Verifica a ligação e a porta.";
        } catch (org.json.JSONException e) {
            return text + "\nAssociação Android · assetlinks.json inválido.";
        } catch (Exception e) {
            return text + "\nLigação falhou. Confirma o endereço, a porta e o acesso à rede.";
        }
    }

    static String meals(JSONObject data) throws Exception {
        JSONArray meals = data.getJSONArray("meals");
        StringBuilder lines = new StringBuilder();
        for (int i = 0; i < Math.min(5, meals.length()); i++) {
            JSONObject meal = meals.getJSONObject(i);
            if (i > 0) lines.append('\n');
            if (meal.optBoolean("eaten")) lines.append("✓ ");
            lines.append(meal.getString("slot")).append(" · ").append(meal.getString("title").replace('\n', ' '));
        }
        if (meals.length() > 5) lines.append("\n+ ").append(meals.length() - 5).append(" na app");
        return meals.length() == 0 ? "Sem refeições planeadas" : lines.toString();
    }
}
