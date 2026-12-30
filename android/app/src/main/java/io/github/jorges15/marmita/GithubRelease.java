package io.github.jorges15.marmita;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

final class GithubRelease {
    static final String RELEASES = "https://github.com/JorgeS15/Marmita/releases";
    private static final String API = "https://api.github.com/repos/JorgeS15/Marmita/releases/latest";
    final String version;
    final int code;
    final String url;
    private final String digest;
    private final long size;

    private GithubRelease(String version, int code, String url, String digest, long size) {
        this.version = version;
        this.code = code;
        this.url = url;
        this.digest = digest;
        this.size = size;
    }

    static boolean checkDue(long now, long success, long attempt) {
        return (success == 0 || now < success || now - success >= TimeUnit.DAYS.toMillis(1))
                && (attempt == 0 || now < attempt || now - attempt >= TimeUnit.MINUTES.toMillis(15));
    }

    // Mesmo cálculo de versionCode que em app/build.gradle.
    static int versionCode(String version) throws IOException {
        if (!version.matches("(0|[1-9][0-9]{0,4})([.](0|[1-9][0-9]?)){2}"))
            throw new IOException("Versão inválida");
        String[] parts = version.split("[.]");
        return Integer.parseInt(parts[0]) * 10000 + Integer.parseInt(parts[1]) * 100
                + Integer.parseInt(parts[2]);
    }

    static GithubRelease parse(String json, long installed) throws JSONException, IOException {
        JSONObject release = new JSONObject(json);
        if (release.getBoolean("draft") || release.getBoolean("prerelease")) return null;
        String tag = release.getString("tag_name");
        if (!tag.startsWith("v")) throw new IOException("Tag inválida");
        String version = tag.substring(1);
        int code = versionCode(version);
        if (code <= installed) return null;
        String name = "marmita-" + version + "-release.apk";
        String url = RELEASES + "/download/" + tag + "/" + name;
        JSONArray assets = release.getJSONArray("assets");
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            if (!name.equals(asset.optString("name")) || !url.equals(asset.optString("browser_download_url")))
                continue;
            String digest = asset.optString("digest");
            long size = asset.optLong("size", -1);
            if (size > 0 && size <= 64 * 1024 * 1024 && digest.matches("sha256:[a-f0-9]{64}"))
                return new GithubRelease(version, code, url, digest, size);
        }
        throw new IOException("APK oficial indisponível");
    }

    static GithubRelease latest(long installed) throws IOException, JSONException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        fetch(API, bytes, 1024 * 1024, null);
        return parse(bytes.toString("UTF-8"), installed);
    }

    void download(File file) throws IOException, NoSuchAlgorithmException {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (FileOutputStream out = new FileOutputStream(file)) {
            fetch(url, out, size, sha);
        }
        StringBuilder actual = new StringBuilder("sha256:");
        for (byte b : sha.digest()) actual.append(String.format(Locale.ROOT, "%02x", b & 255));
        if (file.length() != size || !digest.contentEquals(actual))
            throw new IOException("Ficheiro incompleto ou alterado");
    }

    private static void fetch(String address, OutputStream out, long limit, MessageDigest sha)
            throws IOException {
        URL current = new URL(address);
        for (int redirects = 0; redirects <= 4; redirects++) {
            String host = current.getHost();
            if (!"https".equals(current.getProtocol()) || !("api.github.com".equals(host)
                    || "github.com".equals(host) || host.endsWith(".githubusercontent.com")))
                throw new IOException("Destino inesperado");
            HttpURLConnection conn = (HttpURLConnection) current.openConnection();
            try {
                conn.setRequestProperty("User-Agent", "Marmita-Android");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(10000);
                conn.setInstanceFollowRedirects(false);
                int status = conn.getResponseCode();
                if (status >= 300 && status < 400 && conn.getHeaderField("Location") != null) {
                    current = new URL(current, conn.getHeaderField("Location"));
                    continue;
                }
                if (status != 200) throw new IOException("GitHub HTTP " + status);
                try (InputStream in = conn.getInputStream()) {
                    byte[] buffer = new byte[16384];
                    int n;
                    while ((n = in.read(buffer)) != -1) {
                        limit -= n;
                        if (limit < 0 || Thread.currentThread().isInterrupted())
                            throw new IOException("Transferência interrompida");
                        if (sha != null) sha.update(buffer, 0, n);
                        out.write(buffer, 0, n);
                    }
                }
                return;
            } finally {
                conn.disconnect();
            }
        }
        throw new IOException("Demasiados redirecionamentos");
    }
}
