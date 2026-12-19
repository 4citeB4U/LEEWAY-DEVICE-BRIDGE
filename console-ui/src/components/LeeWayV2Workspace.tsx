import React from 'react';

export function LeeWayV2Workspace() {
  const source = `${import.meta.env.BASE_URL}qualification/leeway-device-bridge-v2-branded.html`;

  return (
    <main className="lw-v2-workspace" aria-label="LeeWay Device Bridge V2 workspace">
      <iframe
        className="lw-v2-workspace__frame"
        src={source}
        title="LeeWay Device Bridge V2"
        sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"
      />
    </main>
  );
}
