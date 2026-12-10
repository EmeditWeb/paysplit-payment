"use client";

import { Button, EmptyState, Input, StatusBadge } from "@paysplit/ui";
import { useState } from "react";
import {
  type SecurityFeedback,
  SecurityHeading,
  SecurityNotice,
  securityActions,
  securityOutline,
} from "./security-ui";
import { formatDate } from "./shared";

export type BiometricDevice = {
  id: string;
  name: string;
  addedAt: string;
  lastUsedAt: string | null;
  current?: boolean;
};

export type BiometricDeviceAction = { type: "rename" | "remove"; deviceId: string };

export type BiometricsScreenProps = {
  support: "supported" | "unsupported" | "checking";
  devices: readonly BiometricDevice[];
  action?: BiometricDeviceAction | null;
  feedback?: SecurityFeedback;
  onAddDevice: () => void;
  onRequestRename: (deviceId: string) => void;
  onRename: (deviceId: string, name: string) => void;
  onRequestRemove: (deviceId: string) => void;
  onRemove: (deviceId: string) => void;
  onCancelAction: () => void;
};

function RenameDevice({
  device,
  busy,
  onRename,
  onCancel,
}: {
  device: BiometricDevice;
  busy: boolean;
  onRename: BiometricsScreenProps["onRename"];
  onCancel: () => void;
}) {
  const [name, setName] = useState(device.name);
  const changed = name.trim() && name.trim() !== device.name;
  return (
    <form
      className="grid gap-4"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && changed) onRename(device.id, name.trim());
      }}
    >
      <Input
        label="Device name"
        value={name}
        maxLength={80}
        required
        disabled={busy}
        onChange={(event) => setName(event.currentTarget.value)}
      />
      <div className={securityActions}>
        <Button variant="outline" className={securityOutline} disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !changed}>
          Save name
        </Button>
      </div>
    </form>
  );
}

export function BiometricsScreen({ support, devices, action, feedback, ...actions }: BiometricsScreenProps) {
  const device = action ? devices.find(({ id }) => id === action.deviceId) : undefined;
  const busy = feedback?.status === "loading";
  if (device && action) {
    const rename = action.type === "rename";
    return (
      <div className="grid min-w-0 gap-4">
        <SecurityHeading key={`${action.type}:${device.id}`}>
          {rename ? "Rename device" : "Remove this device?"}
        </SecurityHeading>
        <SecurityNotice feedback={feedback} />
        {rename ? (
          <RenameDevice
            key={device.id}
            device={device}
            busy={busy}
            onRename={actions.onRename}
            onCancel={actions.onCancelAction}
          />
        ) : (
          <>
            <p className="text-sm text-field-hint [overflow-wrap:anywhere]">
              You’ll need another sign-in method on <strong>{device.name}</strong> after removing it.
            </p>
            <div className={securityActions}>
              <Button
                variant="outline"
                className={securityOutline}
                disabled={busy}
                onClick={actions.onCancelAction}
              >
                Cancel
              </Button>
              <Button
                variant="outline"
                className="border border-danger text-danger"
                disabled={busy}
                onClick={() => actions.onRemove(device.id)}
              >
                Remove device
              </Button>
            </div>
          </>
        )}
      </div>
    );
  }
  const currentAdded = devices.some(({ current }) => current);
  const canAdd = support === "supported" && !currentAdded;
  const add = (
    <Button disabled={busy} onClick={actions.onAddDevice}>
      Add this device
    </Button>
  );
  return (
    <div className="grid min-w-0 gap-4">
      <SecurityHeading>Sign in with your device</SecurityHeading>
      <p className="text-sm text-field-hint">
        Use your fingerprint, face or device PIN to sign in. Your device handles the check.
      </p>
      <SecurityNotice feedback={feedback} />
      {support === "unsupported" ? (
        <p className="rounded-xl border border-border bg-canvas p-3 text-sm text-field-hint">
          This device or browser doesn’t support fingerprint, face or device PIN sign-in. You can still use
          your password.
        </p>
      ) : null}
      {support === "checking" ? (
        <p role="status" className="text-sm text-field-hint">
          Checking whether this device supports biometrics…
        </p>
      ) : null}
      {devices.length ? (
        <>
          <ul aria-label="Added devices" className="grid gap-3">
            {devices.map((item) => (
              <li key={item.id} className="grid min-w-0 gap-3 rounded-xl border border-border bg-canvas p-3">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <h4 className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{item.name}</h4>
                  {item.current ? <StatusBadge tone="info">This device</StatusBadge> : null}
                </div>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="mb-1 text-field-hint">Date added</dt>
                    <dd>
                      <time dateTime={item.addedAt}>{formatDate(item.addedAt)}</time>
                    </dd>
                  </div>
                  <div>
                    <dt className="mb-1 text-field-hint">Last used</dt>
                    <dd>
                      {item.lastUsedAt ? (
                        <time dateTime={item.lastUsedAt}>{formatDate(item.lastUsedAt)}</time>
                      ) : (
                        "Never"
                      )}
                    </dd>
                  </div>
                </dl>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button
                    variant="outline"
                    size="sm"
                    className={securityOutline}
                    aria-label={`Rename ${item.name}`}
                    disabled={busy}
                    onClick={() => actions.onRequestRename(item.id)}
                  >
                    Rename
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="border border-danger text-danger"
                    aria-label={`Remove ${item.name}`}
                    disabled={busy}
                    onClick={() => actions.onRequestRemove(item.id)}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {canAdd ? <div className={securityActions}>{add}</div> : null}
        </>
      ) : (
        <div className="rounded-xl border border-border bg-canvas">
          <EmptyState
            title="No devices added"
            description="Add a device to use it for your next sign-in."
            action={canAdd ? add : undefined}
          />
        </div>
      )}
    </div>
  );
}
