package io.github.lyrabay.android;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class Vault {
  private static final String ALIAS = "io.github.lyrabay.android.connection";
  private final SharedPreferences prefs;

  Vault(Context context) {
    prefs = context.getSharedPreferences("connection", Context.MODE_PRIVATE);
  }

  private KeyStore store() throws Exception {
    KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
    ks.load(null);
    return ks;
  }

  private SecretKey key(boolean create) throws Exception {
    KeyStore ks = store();
    if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
    if (!create) throw new IOException("keychain");
    KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    gen.init(
        new KeyGenParameterSpec.Builder(
                ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build());
    return gen.generateKey();
  }

  synchronized void save(Navidrome client) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key(true));
    byte[] data = cipher.doFinal(client.privateData());
    boolean saved =
        prefs
            .edit()
            .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
            .putString("data", Base64.encodeToString(data, Base64.NO_WRAP))
            .commit();
    if (!saved) throw new IOException("keychain");
  }

  synchronized Navidrome load() throws Exception {
    String encoded = prefs.getString("data", null);
    if (encoded == null) return null;
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(
        Cipher.DECRYPT_MODE,
        key(false),
        new GCMParameterSpec(128, Base64.decode(prefs.getString("iv", ""), Base64.NO_WRAP)));
    byte[] data = cipher.doFinal(Base64.decode(encoded, Base64.NO_WRAP));
    return new Navidrome(new JSONObject(new String(data, StandardCharsets.UTF_8)));
  }

  synchronized void clear() throws Exception {
    if (!prefs.edit().clear().commit()) throw new IOException("keychain");
    store().deleteEntry(ALIAS);
  }
}
