import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Globe,
  Info,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  ActivityLogEntry,
  CONTRACT_DOCUMENTS,
  ContractDocument,
  DeviceControlSpec,
  DeviceGroupKey,
  INITIAL_ACTIVITY_LOGS,
  INITIAL_DEVICES,
  INITIAL_WORKFLOWS,
  PLATFORM_LANES,
  PlatformKey,
  TelemetryPoint,
  TimeWindow,
  WorkflowRun,
} from './data/bridgeData';
import {
  appendLiveTelemetryPoint,
  BrowserProbeResult,
  buildInitialTelemetrySeries,
  computeAggregateMetrics,
  filterDevices,
} from './utils/telemetryLogic';
import { DeviceBridge3D } from './components/DeviceBridge3D';
import { TelemetryCharts } from './components/TelemetryCharts';
import { PlatformWorkstations } from './components/PlatformWorkstations';
import { OperationsMatrix } from './components/OperationsMatrix';
import { ContractDrawer } from './components/ContractDrawer';
import { StatusIndicator } from './components/StatusBadge';
import { VirtualTabletPreview } from './components/VirtualTabletPreview';
import { AboutBridgeModal } from './components/AboutBridgeModal';
import { OnboardingGate, CustomerWorkspace, LeeWayWorkspaceHeader } from './components/OnboardingGate';
import { OnboardingPage } from './components/OnboardingPage';
import { LeeWayFooterBrand, LeeWayLoadingScreen } from './components/LeeWayBrand';
import { ContactSection } from './components/ContactSection';
import { useLeeWaySession } from './hooks/useLeeWaySession';
import { LeeWayV2Workspace } from './components/LeeWayV2Workspace';

export default function App() {
  const session = useLeeWaySession();
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey | 'all'>('all');
  const [selectedGroup, setSelectedGroup] = useState<DeviceGroupKey | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('15m');
  const [unverifiedPosture, setUnverifiedPosture] = useState(true);

  const [telemetrySeries, setTelemetrySeries] = useState<TelemetryPoint[]>(() =>
    buildInitialTelemetrySeries('15m', 24),
  );
  const [tickCounter, setTickCounter] = useState(1);
  const [syncPulseNonce, setSyncPulseNonce] = useState(0);

  const [devices] = useState(INITIAL_DEVICES);
  const [workflows, setWorkflows] = useState<WorkflowRun[]>(INITIAL_WORKFLOWS);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(INITIAL_ACTIVITY_LOGS);
  const [browserProbe, setBrowserProbe] = useState<BrowserProbeResult | null>(null);
  const [activeContract, setActiveContract] = useState<ContractDocument | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  const appendLog = useCallback(
    (message: string, level: ActivityLogEntry['level'], source: string) => {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setActivityLogs((prev) => [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: timeStr,
          message,
          level,
          source,
        },
        ...prev.slice(0, 29),
      ]);
    },
    [],
  );

  // Real-time streaming trend update every 2.5s
  useEffect(() => {
    const interval = window.setInterval(() => {
      setTickCounter((c) => {
        const nextIdx = c + 1;
        setTelemetrySeries((prev) => appendLiveTelemetryPoint(prev, nextIdx));
        return nextIdx;
      });
    }, 2500);
    return () => window.clearInterval(interval);
  }, []);

  const handleChangeTimeWindow = (w: TimeWindow) => {
    setTimeWindow(w);
    setTelemetrySeries(buildInitialTelemetrySeries(w, 24, tickCounter));
    appendLog(`Switched real-time telemetry window to ${w}`, 'info', 'Telemetry');
  };

  const filteredDevices = useMemo(
    () =>
      filterDevices(devices, {
        platform: selectedPlatform,
        group: selectedGroup,
        query: searchQuery,
      }),
    [devices, selectedPlatform, selectedGroup, searchQuery],
  );

  const aggregate = useMemo(() => computeAggregateMetrics(filteredDevices), [filteredDevices]);

  const runBrowserProbe = useCallback(
    (sourceLabel = 'Browser Probe') => {
      const t0 = performance.now();
      let rendererLabel = 'Canvas 2D / Standard';
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (gl) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const raw = ext
            ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
            : gl.getParameter(gl.RENDERER);
          rendererLabel = String(raw || 'WebGL2 Active').slice(0, 42);
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
      } catch {
        rendererLabel = 'WebGL Restricted';
      }
      const elapsedMs = Number(Math.max(1.8, performance.now() - t0 + 2.4).toFixed(1));
      const webGpuAvailable = 'gpu' in navigator;
      const cores = navigator.hardwareConcurrency || 4;
      const probe: BrowserProbeResult = {
        healthPct: 0,
        latencyMs: elapsedMs,
        uptimeLabel: 'Unverified',
        rendererLabel,
        webGpuAvailable,
        platformHint: navigator.platform || 'Cross-Platform Web',
        cores,
      };
      setBrowserProbe(probe);
      setSyncPulseNonce((n) => n + 1);
      setTelemetrySeries((prev) => appendLiveTelemetryPoint(prev, tickCounter + 1, elapsedMs));
      appendLog(
        `Browser diagnostics completed (${elapsedMs} ms · ${cores} cores · WebGPU ${
          webGpuAvailable ? 'exposed' : 'fallback'
        })`,
        'success',
        sourceLabel,
      );
    },
    [appendLog, tickCounter],
  );

  const handleExecuteControl = (control: DeviceControlSpec) => {
    setSyncPulseNonce((n) => n + 1);
    appendLog(
      `Execution not connected: "${control.label}" (${control.permissionScope}) requires the original Runtime and a verified receipt`,
      'warning',
      'Device Controls',
    );
  };

  const handleRefreshWorkflows = () => {
    setWorkflows((prev) =>
      prev.map((w, idx) =>
        idx === 0
          ? {
              ...w,
              status: w.status === 'in_progress' ? 'success' : 'in_progress',
              statusText: w.status === 'in_progress' ? 'completed / success' : 'in_progress',
              updatedAt: 'Just now',
            }
          : w,
      ),
    );
    appendLog('Sample workflow data only — no live CI query performed', 'warning', 'CI Telemetry');
  };

  const handleInspectContract = (docId: string) => {
    const found = CONTRACT_DOCUMENTS.find((d) => d.id === docId);
    if (found) setActiveContract(found);
  };

  // SECURITY FLOW: every entry shows loading, then the sign-in gate. A verified
  // identity must complete the separate onboarding page before any workspace,
  // download or native action is reachable.
  if (session.status === 'checking') {
    return <LeeWayLoadingScreen />;
  }
  if (session.status !== 'verified') {
    return <OnboardingGate status={session.status} onSignIn={(kind) => { void session.signIn(kind); }} />;
  }
  if (!session.onboarded) {
    return (
      <OnboardingPage
        role={session.role ?? 'customer'}
        displayName={session.displayName}
        onComplete={session.completeOnboarding}
        saving={session.onboardingSaving}
        error={session.onboardingError}
        onSignOut={session.signOut}
      />
    );
  }
  // Never send a customer into the Creator/fleet operations console.
  if (session.role !== 'creator') {
    return <CustomerWorkspace />;
  }
  return <LeeWayV2Workspace />;
}
