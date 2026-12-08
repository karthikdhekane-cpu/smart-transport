// Student Repository - Manages student data

import { BaseRepository } from './BaseRepository';
import { Student } from '../types';

export class StudentRepository extends BaseRepository<Student> {
  constructor() { super('students'); }
  async getByBus(busId: string): Promise<Student[]> {
    return this.findByField('busId', busId);
  }
}
