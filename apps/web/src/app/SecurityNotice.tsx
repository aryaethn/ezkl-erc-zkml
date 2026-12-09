import { TriangleAlert } from "lucide-react";

// Shown on every screen (rendered by RootLayout). On 2026-12-06 the Ethereum
// Foundation advised treating BN254 as insecure, and on 2026-12-07 EZKL
// deprecated its public version. Every EZKL proof and verifier the kit uses
// is on BN254, so an "Accepted" here must not read as "safe to rely on".
export const EF_BN254_WARNING_URL =
  "https://blog.ethereum.org/2026/12/06/bn254-security-warning";
export const EZKL_DEPRECATION_URL = "https://github.com/zkonduit/ezkl#readme";

export function SecurityNotice() {
  return (
    <aside
      aria-label="Security notice"
      className="border-b border-warn/35 bg-warn/10 px-4 py-2 text-sm"
    >
      <p className="flex gap-2">
        <TriangleAlert
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-warn"
        />
        <span>
          <strong>BN254 warning.</strong> The{" "}
          <a href={EF_BN254_WARNING_URL} className="underline">
            Ethereum Foundation
          </a>{" "}
          now advises treating the BN254 curve as insecure, and EZKL has{" "}
          <a href={EZKL_DEPRECATION_URL} className="underline">
            deprecated its public version
          </a>
          . Every EZKL proof and verifier in this kit uses BN254: an
          &ldquo;Accepted&rdquo; result shows how the standards fit together,
          not that a proof is safe to rely on.
        </span>
      </p>
    </aside>
  );
}
