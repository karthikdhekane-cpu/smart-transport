// Driver Behaviour Score Service
// Monitors driver behavior and calculates safety scores

export interface DriverRanking {
  driverId: string;
  driverName: string;
  busId: string;
  safetyScore: number;
  trips: number;
}

export interface DriverAttention {
  driverId: string;
  driverName: string;
  busId: string;
  score: number;
  reasons: string[];
}

class DriverBehaviourScoreService {
  private driverData: Map<string, { score: number; trips: number }> = new Map();

  constructor() {
    // Initialize with mock data
    this.driverData.set('DRV-001', { score: 94, trips: 1240 });
    this.driverData.set('DRV-002', { score: 88, trips: 980 });
    this.driverData.set('DRV-003', { score: 82, trips: 750 });
    this.driverData.set('DRV-004', { score: 91, trips: 1100 });
  }

  updateDriverScore(driverId: string, score: number, trips: number): void {
    this.driverData.set(driverId, { score, trips });
  }

  getDriverScore(driverId: string): number | undefined {
    return this.driverData.get(driverId)?.score;
  }

  getDriversRequiringAttention(): DriverAttention[] {
    const attention: DriverAttention[] = [];
    const entries = Array.from(this.driverData.entries());
    for (const [driverId, data] of entries) {
      if (data.score < 90) {
        attention.push({
          driverId,
          driverName: `Driver ${driverId}`,
          busId: 'BUS-01',
          score: data.score,
          reasons: data.score < 85 ? ['Excessive speeding', 'Hard braking'] : ['Minor infractions'],
        });
      }
    }
    return attention;
  }

  getDriverRanking(): DriverRanking[] {
    const rankings: DriverRanking[] = [];
    const entries = Array.from(this.driverData.entries());
    for (const [driverId, data] of entries) {
      rankings.push({
        driverId,
        driverName: `Driver ${driverId}`,
        busId: 'BUS-01',
        safetyScore: data.score,
        trips: data.trips,
      });
    }
    return rankings.sort((a, b) => b.safetyScore - a.safetyScore);
  }
}

export const driverBehaviourScoreService = new DriverBehaviourScoreService();