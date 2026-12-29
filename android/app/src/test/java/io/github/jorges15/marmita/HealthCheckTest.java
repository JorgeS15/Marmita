package io.github.jorges15.marmita;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.junit.Test;
import static org.junit.Assert.*;

public class HealthCheckTest {
    private boolean matches(int status, String marker, String body) throws Exception {
        return HealthCheck.matches(new HttpURLConnection(new URL("http://localhost/health")) {
            public int getResponseCode() { return status; }
            public String getHeaderField(String name) {
                return "X-Marmita-Health".equalsIgnoreCase(name) ? marker : null;
            }
            public InputStream getInputStream() {
                return new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8));
            }
            public void connect() {}
            public void disconnect() {}
            public boolean usingProxy() { return false; }
        });
    }

    @Test public void acceptsMarmita() throws Exception {
        assertTrue(matches(200, "1", "ok"));
    }

    @Test public void rejectsUnrelatedPagesAndInvalidResponses() throws Exception {
        assertFalse(matches(200, null, "<html>Other app</html>"));
        assertFalse(matches(200, null, "ok"));
        assertFalse(matches(200, "1", "ok<html>"));
        assertFalse(matches(200, "1", ""));
        assertFalse(matches(302, "1", "ok"));
        assertFalse(matches(503, "1", "ok"));
    }
}
