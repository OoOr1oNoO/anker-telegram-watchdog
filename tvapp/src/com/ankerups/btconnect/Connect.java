package com.ankerups.btconnect;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** am broadcast -n com.ankerups.btconnect/.Connect --es name "Fenda F5060X" [--es addr F0:..] [--ez off true]
 *  prints the result as the broadcast's data: connecting, connected, refused, notbonded, off, error: ... */
public class Connect extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent in) {
        final PendingResult pending = goAsync();
        Bt.connect(ctx, in.getStringExtra("addr"), in.getStringExtra("name"), in.getBooleanExtra("off", false),
                result -> {
                    pending.setResultCode(1);
                    pending.setResultData(result);
                    pending.finish();
                });
    }
}
