// User Service - Business logic for user operations

import { UserRepository } from '../repositories/UserRepository';
import { User } from '../types';

export class UserService {
  private repository = new UserRepository();

  async getAllUsers(): Promise<User[]> {
    return this.repository.getAll();
  }

  async getUserById(id: string): Promise<User | null> {
    return this.repository.getById(id);
  }

  async getUserByEmail(email: string): Promise<User | null> {
    return this.repository.getByEmail(email);
  }
}
