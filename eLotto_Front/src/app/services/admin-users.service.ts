import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface AdminUser {
  id: number;
  user: string;
  name: string;
  whatsApp: string;
  isActive: boolean;
}

export interface AdminUserPage {
  data: AdminUser[];
  totalRecords: number;
  page: number;
  pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly url = `${environment.apiUrl}/AdminUsers`;

  constructor(private readonly http: HttpClient) {}

  getPage(page: number, pageSize: number, search: string): Observable<AdminUserPage> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('search', search);
    return this.http.get<AdminUserPage>(this.url, { params });
  }

  get(id: number): Observable<AdminUser> {
    return this.http.get<AdminUser>(`${this.url}/${id}`);
  }

  update(id: number, name: string, whatsApp: string, confirm: boolean): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}`, { name, whatsApp, confirm });
  }

  assignGift(id: number, amount: number, reason: string, requestId: string): Observable<{ transactionId: number; amount: number; assignedAt: string }> {
    return this.http.post<{ transactionId: number; amount: number; assignedAt: string }>(
      `${this.url}/${id}/wallet-gifts`, { amount, reason, requestId });
  }
}
