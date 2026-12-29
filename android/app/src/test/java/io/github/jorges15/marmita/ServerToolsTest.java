package io.github.jorges15.marmita;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class ServerToolsTest {
    @Test public void verifiesRelationPackageAndCert() throws Exception {
        JSONObject target = new JSONObject().put("namespace", "android_app").put("package_name", "app")
                .put("sha256_cert_fingerprints", new JSONArray().put("AB:CD"));
        JSONArray links = new JSONArray().put(new JSONObject().put("target", target)
                .put("relation", new JSONArray().put("delegate_permission/common.handle_all_urls")));
        assertTrue(ServerTools.linked(links, "app", "ab:cd"));
        assertFalse(ServerTools.linked(links, "other", "ab:cd"));
        assertFalse(ServerTools.linked(links, "app", "00:00"));
        links.getJSONObject(0).put("relation", new JSONArray());
        assertFalse(ServerTools.linked(links, "app", "AB:CD"));
    }

    @Test public void formatsMeals() throws Exception {
        JSONArray meals = new JSONArray();
        JSONObject data = new JSONObject().put("meals", meals);
        assertEquals("Sem refeições planeadas", ServerTools.meals(data));
        JSONObject lunch = new JSONObject().put("slot", "Almoço").put("title", "Sopa").put("eaten", true);
        meals.put(lunch);
        assertEquals("✓ Almoço · Sopa", ServerTools.meals(data));
        for (int i = 0; i < 6; i++) meals.put(lunch);
        assertTrue(ServerTools.meals(data).endsWith("+ 2 na app"));
    }
}
