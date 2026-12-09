"use client";

import React from "react";

export function PermissionsInfo(): React.ReactElement {
  return (
    <section className="py-7">
      <h2 className="text-base font-bold text-[#141210]">
        Requested Google Drive Permissions
      </h2>
      <p className="mt-1 text-xs text-neutral-600">
        adstudioX follows strict least-privilege OAuth scoping so your personal and workspace files stay private.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4">
          <p className="text-xs font-bold text-emerald-900">
            What we request (<code className="">drive.file</code>)
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-emerald-900/90">
            <li>• Create and write files inside folders created by adstudioX.</li>
            <li>• Read basic profile info (<code className="">openid email profile</code>) to display your masked account.</li>
            <li>• Maintain an offline refresh token for scheduled exports.</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-orange-200/70 bg-[#FFF9F4] p-4">
          <p className="text-xs font-bold text-[#141210]">
            What we NEVER access & how to revoke
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-neutral-700">
            <li>• Cannot read, list, or delete unrelated files in your Google Drive.</li>
            <li>• Click <strong>Disconnect & Revoke</strong> anytime to purge our vault and call Google&apos;s revocation endpoint.</li>
            <li>
              • You can also revoke directly in{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#EA580C] underline"
              >
                Google Account Permissions
              </a>
              .
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
