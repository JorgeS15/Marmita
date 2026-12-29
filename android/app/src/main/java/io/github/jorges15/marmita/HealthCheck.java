package io.github.jorges15.marmita;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;

final class HealthCheck {
    private HealthCheck() {}

    static boolean matches(HttpURLConnection connection) throws IOException {
        if (connection.getResponseCode() != 200
                || !"1".equals(connection.getHeaderField("X-Marmita-Health"))) return false;
        // Ler no máximo três bytes, mesmo que o servidor devolva uma página inteira.
        try (InputStream body = connection.getInputStream()) {
            return body.read() == 'o' && body.read() == 'k' && body.read() == -1;
        }
    }
}
