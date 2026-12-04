import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { NotificationService } from '../../core/notifications/notification.service';
import { AdminUsersService } from '../../services/admin-users.service';
import { AdminUserGiftDialogComponent } from './admin-user-gift-dialog.component';

describe('Admin wallet gifts', () => {
  let service: jasmine.SpyObj<AdminUsersService>;
  let notifications: jasmine.SpyObj<NotificationService>;
  let dialog: jasmine.SpyObj<MatDialogRef<AdminUserGiftDialogComponent, boolean>>;
  let component: AdminUserGiftDialogComponent;

  beforeEach(() => {
    service = jasmine.createSpyObj<AdminUsersService>('AdminUsersService', ['assignGift']);
    notifications = jasmine.createSpyObj<NotificationService>('NotificationService', ['confirm', 'show']);
    dialog = jasmine.createSpyObj<MatDialogRef<AdminUserGiftDialogComponent, boolean>>('MatDialogRef', ['close']);
    const cdr = jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['markForCheck']);
    component = new AdminUserGiftDialogComponent(
      { id: 15, user: 'destinatario', name: 'Usuario prueba', whatsApp: '+526620000000', isActive: true },
      dialog, new FormBuilder(), service, notifications, cdr);
    component.form.setValue({ amount: 100.25, reason: '  Cortesía  ' });
    component.form.markAsDirty();
  });

  it('requires an explicit affirmative confirmation before crediting', async () => {
    notifications.confirm.and.resolveTo(false);
    await component.save();
    expect(service.assignGift).not.toHaveBeenCalled();
    expect(component.saving).toBeFalse();
  });

  it('rejects an invalid amount without requesting confirmation or credit', async () => {
    component.form.controls.amount.setValue(0);
    await component.save();
    expect(notifications.confirm).not.toHaveBeenCalled();
    expect(service.assignGift).not.toHaveBeenCalled();
  });

  it('retries an uncertain response with the same reference and immutable values', async () => {
    notifications.confirm.and.resolveTo(true);
    service.assignGift.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await component.save();
    const initial = service.assignGift.calls.mostRecent().args;
    expect(component.form.disabled).toBeTrue();
    expect(component.retryPending).toBeTrue();
    service.assignGift.and.returnValue(of({ transactionId: 12, amount: 100.25, assignedAt: '2026-12-03T10:00:00' }));
    await component.save();
    expect(service.assignGift.calls.mostRecent().args).toEqual(initial);
    expect(initial[0]).toBe(15);
    expect(initial[2]).toBe('Cortesía');
    expect(notifications.confirm).toHaveBeenCalledTimes(1);
    expect(dialog.close).toHaveBeenCalledOnceWith(true);
  });

  it('ignores duplicate submissions while an assignment is in progress', async () => {
    notifications.confirm.and.resolveTo(true);
    service.assignGift.and.returnValue(new Subject<{ transactionId: number; amount: number; assignedAt: string }>());
    await component.save();
    await component.save();
    expect(service.assignGift).toHaveBeenCalledTimes(1);
    expect(component.form.disabled).toBeTrue();
  });
});
