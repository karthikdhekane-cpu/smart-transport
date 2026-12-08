// Speed Monitoring Service
// Monitors bus speeds and detects overspeeding

export interface SpeedSummary {
  overspeedCount: number;
  avgSpeed: number;
  maxSpeed: number;
}

export interface SpeedData {
  busId: string;
  speed: number;
  maxSpeedLimit: number;
  isOverspeeding: boolean;
  timestamp: number;
}

class SpeedMonitoringService {
  private speedData: Map<string, SpeedData> = new Map();
  private maxSpeedLimit = 60; // km/h

  // Simulated data for demo
  private simulatedSpeeds: Map<string, number> = new Map();

  constructor() {
    // Initialize with mock speeds
    this.simulatedSpeeds.set('BUS-01', 45);
    this.simulatedSpeeds.set('BUS-02', 38);
    this.simulatedSpeeds.set('BUS-03', 55);
    this.simulatedSpeeds.set('BUS-04', 62);
  }

  updateSpeed(busId: string, speed: number): void {
    const isOverspeeding = speed > this.maxSpeedLimit;
    this.speedData.set(busId, {
      busId,
      speed,
      maxSpeedLimit: this.maxSpeedLimit,
      isOverspeeding,
      timestamp: Date.now(),
    });
  }

  getSpeed(busId: string): number | undefined {
    return this.speedData.get(busId)?.speed;
  }

  getOverspeedingVehicles(): string[] {
    const overspeeding: string[] = [];
    const entries = Array.from(this.speedData.entries());
    for (const [busId, data] of entries) {
      if (data.isOverspeeding) {
        overspeeding.push(busId);
      }
    }
    return overspeeding;
  }

  getFleetSpeedSummary(): SpeedSummary {
    const speeds = Array.from(this.speedData.values());
    if (speeds.length === 0) {
      return {
        overspeedCount: 0,
        avgSpeed: 0,
        maxSpeed: 0,
      };
    }

    const avgSpeed = speeds.reduce((sum, d) => sum + d.speed, 0) / speeds.length;
    const maxSpeed = Math.max(...speeds.map(d => d.speed));

    return {
      overspeedCount: this.getOverspeedingVehicles().length,
      avgSpeed: Math.round(avgSpeed),
      maxSpeed,
    };
  }
}

export const speedMonitoringService = new SpeedMonitoringService();