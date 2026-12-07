package com.ankerups.btconnect;

import android.app.Activity;
import android.bluetooth.BluetoothA2dp;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** The menu on the TV: the paired devices, OK on one connects it (or disconnects it when it is connected). */
public class Main extends Activity {
    private LinearLayout list;
    private TextView status;
    private BluetoothA2dp a2dp;

    private final BroadcastReceiver changed = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { refresh(); }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(96, 48, 96, 48);
        TextView title = new TextView(this);
        title.setText("Bluetooth: OK — подключить / отключить");
        title.setTextSize(28);
        status = new TextView(this);
        status.setTextSize(20);
        list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        root.addView(title);
        root.addView(status);
        root.addView(list);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null) { status.setText("Нет Bluetooth"); return; }
        adapter.getProfileProxy(this, new BluetoothProfile.ServiceListener() {
            @Override public void onServiceConnected(int p, BluetoothProfile proxy) { a2dp = (BluetoothA2dp) proxy; refresh(); }
            @Override public void onServiceDisconnected(int p) { a2dp = null; }
        }, BluetoothProfile.A2DP);
        registerReceiver(changed, new IntentFilter(BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED));
    }

    @Override protected void onDestroy() {
        try { unregisterReceiver(changed); } catch (IllegalArgumentException ignored) { }
        if (a2dp != null) BluetoothAdapter.getDefaultAdapter().closeProfileProxy(BluetoothProfile.A2DP, a2dp);
        super.onDestroy();
    }

    private void refresh() {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (a2dp == null || adapter == null) return;
        if (!adapter.isEnabled()) { status.setText("Bluetooth выключен"); return; }
        int focused = list.indexOfChild(list.getFocusedChild());
        list.removeAllViews();
        for (final BluetoothDevice d : adapter.getBondedDevices()) {
            int state = a2dp.getConnectionState(d);
            final boolean on = state == BluetoothProfile.STATE_CONNECTED;
            String mark = on ? "● подключена" : state == BluetoothProfile.STATE_CONNECTING ? "… подключается" : "○";
            Button b = new Button(this);
            b.setText(d.getName() + "   " + mark);
            b.setTextSize(22);
            b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            b.setOnClickListener(v -> {
                status.setText((on ? "Отключаю " : "Подключаю ") + d.getName() + "…");
                Bt.connect(this, d.getAddress(), null, on, r -> runOnUiThread(() -> {
                    status.setText(d.getName() + ": " + r);
                    refresh();
                }));
            });
            list.addView(b);
        }
        if (list.getChildCount() == 0) status.setText("Нет сопряжённых устройств");
        if (focused >= 0 && focused < list.getChildCount()) list.getChildAt(focused).requestFocus();
    }
}
