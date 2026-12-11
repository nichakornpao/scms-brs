import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface RequisitionItemLine {
  name: string;
  qty: string;
  unit: string;
  note?: string;
}

export interface StaffRequisition {
  RequisitionID: number;
  AssessmentID: number | null;
  PlotID: number;
  PlotCode: string;
  AreaRai: number;
  FarmerID: number;
  FarmerName: string;
  QuotaCode: string;
  FarmerPhone: string | null;
  ZoneCode: string | null;
  Subdistrict: string | null;
  District: string | null;
  Items: RequisitionItemLine[];
  FarmerNote: string | null;
  IsUrgent: boolean;
  Status: 'PENDING' | 'APPROVED' | 'PICKED_UP' | 'REJECTED';
  AdminNote: string | null;
  ReviewedByName: string | null;
  ReviewedAt: string | null;
  PickedUpAt?: string | null;
  PickedUpByName?: string | null;
  EmailDeliveryStatus: string | null;
  EmailRecipientCount: number;
  SuitabilityLevel: string | null;
  TotalScore: number | null;
  PH: number | null;
  OM: number | null;
  NitrogenN: number | null;
  PhosphorusP: number | null;
  PotassiumK: number | null;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface StaffRequisitionsResponse {
  summary: {
    total: number;
    pendingCount: number;
    urgentPendingCount: number;
    approvedCount: number;
    pickedUpCount: number;
    rejectedCount: number;
  };
  zones: string[];
  myAssignedZones: string | null;
  data: StaffRequisition[];
}

export interface StaffNotificationItem {
  NotificationID: number;
  RequisitionID: number | null;
  ZoneCode: string | null;
  Title: string;
  Message: string;
  FarmerName?: string | null;
  QuotaCode?: string | null;
  IsUrgent: boolean;
  IsRead: boolean;
  RequisitionStatus?: string | null;
  CreatedAt: string;
}

@Injectable({ providedIn: 'root' })
export class RequisitionService {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;

  list(filters: {
    status?: string;
    zone?: string;
    search?: string;
    urgentOnly?: boolean;
    myZonesOnly?: boolean;
  } = {}): Promise<StaffRequisitionsResponse> {
    let params = new HttpParams();
    if (filters.status) params = params.set('status', filters.status);
    if (filters.zone) params = params.set('zone', filters.zone);
    if (filters.search) params = params.set('search', filters.search);
    if (filters.urgentOnly) params = params.set('urgentOnly', '1');
    if (filters.myZonesOnly) params = params.set('myZonesOnly', '1');
    return firstValueFrom(this.http.get<StaffRequisitionsResponse>(`${this.base}/requisitions`, { params }));
  }

  review(requisitionId: number, payload: { status: 'APPROVED' | 'REJECTED'; adminNote?: string }): Promise<any> {
    return firstValueFrom(this.http.patch<any>(`${this.base}/requisitions/${requisitionId}/review`, payload));
  }

  markPickedUp(requisitionId: number, pickedUp = true): Promise<any> {
    return firstValueFrom(this.http.patch<any>(`${this.base}/requisitions/${requisitionId}/pickup`, { pickedUp }));
  }

  delete(requisitionId: number): Promise<{ deleted: boolean; requisitionId: number }> {
    return firstValueFrom(this.http.delete<{ deleted: boolean; requisitionId: number }>(`${this.base}/requisitions/${requisitionId}`));
  }

  getNotifications(): Promise<{
    unreadCount: number;
    pendingRequisitions: number;
    items: StaffNotificationItem[];
  }> {
    return firstValueFrom(this.http.get<any>(`${this.base}/notifications`));
  }

  markRead(notificationId: number): Promise<{ ok: boolean }> {
    return firstValueFrom(this.http.patch<{ ok: boolean }>(`${this.base}/notifications/${notificationId}/read`, {}));
  }

  markAllRead(): Promise<{ ok: boolean }> {
    return firstValueFrom(this.http.post<{ ok: boolean }>(`${this.base}/notifications/read-all`, {}));
  }
}
