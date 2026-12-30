package io.github.jorges15.marmita;

import java.io.IOException;
import org.junit.Test;
import static org.junit.Assert.*;

public class GithubReleaseTest {
    private static final String APK = "marmita-1.16.0-release.apk";
    private static final String RELEASE = "{\"tag_name\":\"v1.16.0\",\"draft\":false,\"prerelease\":false,"
            + "\"assets\":[{\"name\":\"" + APK + "\",\"size\":123456,\"digest\":\"sha256:"
            + "ab".repeat(32) + "\",\"browser_download_url\":\"" + GithubRelease.RELEASES
            + "/download/v1.16.0/" + APK + "\"}]}";

    @Test public void retryAfterOfflineLaunch() {
        long t = 100000000L;
        assertTrue(GithubRelease.checkDue(t, 0, 0));
        assertFalse(GithubRelease.checkDue(t + 899999, 0, t));
        assertTrue(GithubRelease.checkDue(t + 900000, 0, t));
        assertFalse(GithubRelease.checkDue(t + 900000, t, t));
        assertTrue(GithubRelease.checkDue(t + 86400000, t, t));
        assertTrue(GithubRelease.checkDue(t - 1, t, t));
    }

    @Test public void stableUpgradeOnly() throws Exception {
        assertEquals(11600, GithubRelease.parse(RELEASE, 11501).code);
        assertEquals(11010, GithubRelease.versionCode("1.10.10"));
        assertNull(GithubRelease.parse(RELEASE, 11600));
        assertNull(GithubRelease.parse(RELEASE, 20101));
        assertNull(GithubRelease.parse(RELEASE.replace("false", "true"), 11501));
        assertNull(GithubRelease.parse(RELEASE.replace("prerelease\":false", "prerelease\":true"), 11501));
    }

    @Test public void invalidAssets() {
        for (String invalid : new String[] {
                RELEASE.replace("release.apk", "debug.apk"),
                RELEASE.replace("github.com", "example.org"),
                RELEASE.replace("sha256:", "sha1:"),
                RELEASE.replace("123456", "999999999"),
                RELEASE.replace("1.16.0", "1.16.0-beta"),
                RELEASE.replace("1.16.0", "1.16.100") }) {
            assertThrows(IOException.class, () -> GithubRelease.parse(invalid, 11501));
        }
    }
}
