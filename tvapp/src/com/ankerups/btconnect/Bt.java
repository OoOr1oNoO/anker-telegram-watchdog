package com.ankerups.btconnect;

import android.bluetooth.BluetoothA2dp;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.content.SharedPreferences;

/** Connecting a paired speaker: BluetoothA2dp.connect() is hidden, so it is called through reflection
 *  (allowed for apps targeting Android 9 and older; needs BLUETOOTH_ADMIN, which an app gets on install). */
final class Bt {
    interface Done { void done(String result); }

    private Bt() {}

    /** The paired device by address or name, null if there is none. */
    static BluetoothDevice find(String addr, String name) {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null) return null;
        for (BluetoothDevice d : adapter.getBondedDevices()) {
            if ((addr != null && addr.equalsIgnoreCase(d.getAddress())) || (name != null && name.equals(d.getName()))) {
                return d;
            }
        }
        return null;
    }

    /** Remembers the paired devices' addresses by name (a speaker that forgot its key loses its bond on the
     *  TV too, and the name with it) and returns the remembered address of this name, null if none. */
    static String remember(Context ctx, String name) {
        SharedPreferences prefs = ctx.getSharedPreferences("addr", Context.MODE_PRIVATE);
        SharedPreferences.Editor edit = prefs.edit();
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter != null) {
            for (BluetoothDevice d : adapter.getBondedDevices()) {
                if (d.getName() != null) edit.putString(d.getName(), d.getAddress());
            }
        }
        edit.apply();
        return name == null ? null : prefs.getString(name, null);
    }

    /** Connects (or with disconnect, disconnects) the device; done gets "connected" (already),
     *  "connecting", "disconnecting", "pairing" (not paired: bonding started with its remembered address, the
     *  TV asks to confirm), "refused", "notbonded", "off" or "error: ...". */
    static void connect(Context ctx, String addr, String name, boolean disconnect, Done done) {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) { done.done("off"); return; }
        if (addr != null && name != null) {
            ctx.getSharedPreferences("addr", Context.MODE_PRIVATE).edit().putString(name, addr).apply();
        }
        String known = remember(ctx, name);
        final BluetoothDevice device = find(addr, name);
        if (device == null) {
            String to = addr != null ? addr : known;
            if (disconnect || to == null || !BluetoothAdapter.checkBluetoothAddress(to)) { done.done("notbonded"); return; }
            done.done(adapter.getRemoteDevice(to).createBond() ? "pairing" : "refused");
            return;
        }
        boolean ok = adapter.getProfileProxy(ctx.getApplicationContext(), new BluetoothProfile.ServiceListener() {
            @Override public void onServiceConnected(int profile, BluetoothProfile proxy) {
                String result;
                try {
                    BluetoothA2dp a2dp = (BluetoothA2dp) proxy;
                    boolean on = a2dp.getConnectionState(device) == BluetoothProfile.STATE_CONNECTED;
                    if (on != disconnect) {
                        result = on ? "connected" : "disconnected";
                    } else {
                        Object r = BluetoothA2dp.class.getMethod(disconnect ? "disconnect" : "connect",
                                BluetoothDevice.class).invoke(a2dp, device);
                        result = Boolean.TRUE.equals(r) ? (disconnect ? "disconnecting" : "connecting") : "refused";
                    }
                } catch (Throwable e) {
                    Throwable cause = e.getCause() != null ? e.getCause() : e;
                    result = "error: " + cause;
                }
                BluetoothAdapter.getDefaultAdapter().closeProfileProxy(BluetoothProfile.A2DP, proxy);
                done.done(result);
            }

            @Override public void onServiceDisconnected(int profile) {}
        }, BluetoothProfile.A2DP);
        if (!ok) done.done("error: no A2DP");
    }
}
