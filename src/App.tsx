/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HeroScrollDemo } from "@/components/ui/demo";
import KineticGrid from "@/components/ui/kinetic-grid";

export default function App() {
  return (
    <KineticGrid>
      <main className="min-h-screen text-neutral-100">
        <HeroScrollDemo />
      </main>
    </KineticGrid>
  );
}
