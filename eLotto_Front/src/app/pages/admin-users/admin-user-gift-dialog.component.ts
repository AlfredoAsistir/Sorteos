import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { NumericInputComponent } from '../../components/numeric-input/numeric-input.component';
import { FormNavigationDirective } from '../../core/forms/form-navigation.directive';
import { NotificationService } from '../../core/notifications/notification.service';
import { MaterialModule } from '../../material.module';
import { AdminUser, AdminUsersService } from '../../services/admin-users.service';

@Component({
  selector: 'app-admin-user-gift-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MaterialModule, NumericInputComponent, FormNavigationDirective],
  template: `
    <h2 mat-dialog-title>Asignar saldo de regalo</h2>
    <form [formGroup]="form" appFormNavigation (ngSubmit)="save()">
      <mat-dialog-content>
        <p><strong>{{ user.name }}</strong><br />{{ user.user }} · {{ user.whatsApp }}</p>
        <app-numeric-input label="Importe de regalo" formControlName="amount"
          [integerDigits]="12" [decimalDigits]="2" />
        @if (form.controls.amount.touched && form.controls.amount.invalid) {
          <p class="field-error">Ingresa un importe mayor a cero con hasta dos decimales.</p>
        }
        <mat-form-field appearance="outline">
          <mat-label>Motivo del regalo</mat-label>
          <input matInput formControlName="reason" maxlength="450" />
          @if (form.controls.reason.touched && form.controls.reason.invalid) {
            <mat-error>Ingresa el motivo del regalo.</mat-error>
          }
        </mat-form-field>
        <p>Se abonará al saldo disponible del usuario. Se registrarán el administrador y la fecha de asignación.</p>
        @if (retryPending) {
          <p role="status">No se pudo confirmar el resultado. Reintenta la misma asignación para consultar o completar el abono sin duplicarlo.</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-stroked-button type="button" (click)="close()" [disabled]="saving">Cerrar</button>
        <button mat-flat-button color="primary" type="submit" [disabled]="saving || form.invalid || !form.dirty">
          {{ saving ? 'Procesando...' : retryPending ? 'Reintentar asignación' : 'Asignar saldo' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: [`
    mat-dialog-content { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    mat-form-field { width: 100%; }
    p { margin: 0; overflow-wrap: anywhere; }
    .field-error { color: var(--mat-sys-error, #b3261e); }
    mat-dialog-actions { gap: 8px; padding: 16px 24px 24px; }
    @media (max-width: 500px) { mat-dialog-actions { flex-direction: column; align-items: stretch; } mat-dialog-actions button { width: 100%; } }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUserGiftDialogComponent {
  readonly form = this.fb.group({
    amount: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01), Validators.max(999999999999.99)]),
    reason: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(450), Validators.pattern(/\S/)]),
  });
  saving = false;
  retryPending = false;
  private requestId = crypto.randomUUID();

  constructor(
    @Inject(MAT_DIALOG_DATA) public readonly user: AdminUser,
    private readonly dialogRef: MatDialogRef<AdminUserGiftDialogComponent, boolean>,
    private readonly fb: FormBuilder,
    private readonly service: AdminUsersService,
    private readonly notifications: NotificationService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  close(): void { if (!this.saving) this.dialogRef.close(false); }

  async save(): Promise<void> {
    if (this.saving || this.form.invalid || !this.form.dirty) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    const { amount, reason } = this.form.getRawValue();
    if (!this.retryPending && !await this.notifications.confirm(
      'Confirmar saldo de regalo',
      `¿Asignar ${amount?.toFixed(2)} de saldo de regalo a ${this.user.name} (${this.user.user})?`,
      'Sí, asignar saldo', 'No, cancelar')) {
      this.saving = false;
      this.cdr.markForCheck();
      return;
    }
    this.form.disable();
    this.service.assignGift(this.user.id, amount!, reason.trim(), this.requestId)
      .pipe(finalize(() => { this.saving = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
          this.notifications.show('Saldo asignado', 'El saldo de regalo fue abonado y quedó registrado en los movimientos del usuario.', 'success');
        },
        error: (error: unknown) => {
          const rejected = error instanceof HttpErrorResponse && [400, 401, 403, 404, 409].includes(error.status);
          this.retryPending = !rejected;
          if (rejected) {
            this.form.enable();
            this.requestId = crypto.randomUUID();
          }
          this.notifications.show('Asignación de saldo', rejected
            ? 'La asignación fue rechazada. Revisa los datos y tus permisos e inténtalo nuevamente.'
            : 'No se pudo confirmar el abono. Usa Reintentar asignación para verificarlo sin duplicar el saldo.', 'error');
        },
      });
  }
}
