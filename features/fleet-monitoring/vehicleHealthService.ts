// Vehicle Health Service
// Monitors vehicle health and detects critical issues

export interface VehicleHealthSummary {
  criticalCount: number;
  warningCount: number;
  healthyCount: number;
}

export interface VehicleData {
  busId: string;
  healthScore: number;
  status: 'healthy' | 'warning' | 'critical';
  lastMaintenance: number;
  issues: string[];
  timestamp: number;
}

export interface CriticalVehicle {
  busId: string;
  healthScore: number;
  issues: string[];
}

class VehicleHealthService {
  private vehicleData: Map<string, VehicleData> = new Map();

  constructor() {
    // Initialize with mock data
    this.vehicleData.set('BUS-01', {
      busId: 'BUS-01',
      healthScore: 92,
      status: 'healthy',
      lastMaintenance: Date.now() - 1000 * 60 * 60 * 24 * 30, // 30 days ago
      issues: [],
      timestamp: Date.now(),
    });
    this.vehicleData.set('BUS-02', {
      busId: 'BUS-02',
      healthScore: 78,
      status: 'warning',
      lastMaintenance: Date.now() - 1000 * 60 * 60 * 24 * 60, // 60 days ago
      issues: ['Oil change overdue'],
      timestamp: Date.now(),
    });
    this.vehicleData.set('BUS-03', {
      busId: 'BUS-03',
      healthScore: 45,
      status: 'critical',
      lastMaintenance: Date.now() - 1000 * 60 * 60 * 24 * 120, // 120 days ago
      issues: ['Brake pads worn', 'Low oil'],
      timestamp: Date.now(),
    });
    this.vehicleData.set('BUS-04', {
      busId: 'BUS-04',
      healthScore: 95,
      status: 'healthy',
      lastMaintenance: Date.now() - 1000 * 60 * 60 * 24 * 15, // 15 days ago
      issues: [],
      timestamp: Date.now(),
    });
  }

  updateHealth(busId: string, healthScore: number, issues: string[]): void {
    const status: VehicleData['status'] = healthScore < 50 ? 'critical' : healthScore < 80 ? 'warning' : 'healthy';
    this.vehicleData.set(busId, {
      busId,
      healthScore,
      status,
      lastMaintenance: Date.now(),
      issues,
      timestamp: Date.now(),
    });
  }

  getVehicleData(busId: string): VehicleData | undefined {
    return this.vehicleData.get(busId);
  }

  getCriticalVehicles(): CriticalVehicle[] {
    const critical: CriticalVehicle[] = [];
    const entries = Array.from(this.vehicleData.entries());
    for (const [busId, data] of entries) {
      if (data.status === 'critical') {
        critical.push({
          busId,
          healthScore: data.healthScore,
          issues: data.issues,
        });
      }
    }
    return critical;
  }

  getFleetHealthSummary(): VehicleHealthSummary {
    const vehicles = Array.from(this.vehicleData.values());
    const criticalCount = vehicles.filter(v => v.status === 'critical').length;
    const warningCount = vehicles.filter(v => v.status === 'warning').length;
    const healthyCount = vehicles.filter(v => v.status === 'healthy').length;

    return {
      criticalCount,
      warningCount,
      healthyCount,
    };
  }
}

export const vehicleHealthService = new VehicleHealthService();