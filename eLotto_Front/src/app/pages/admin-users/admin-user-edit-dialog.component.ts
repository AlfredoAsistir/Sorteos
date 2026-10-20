import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { FormNavigationDirective } from '../../core/forms/form-navigation.directive';
import { NotificationService } from '../../core/notifications/notification.service';
import { MaterialModule } from '../../material.module';
import { AdminUser, AdminUsersService } from '../../services/admin-users.service';

@Component({
  selector: 'app-admin-user-edit-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MaterialModule, FormNavigationDirective],
  template: `
    <h2 mat-dialog-title>Editar usuario: {{ user.user }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Nombre</mat-label>
          <input matInput formControlName="name" maxlength="150" autocomplete="name" />
          @if (form.controls.name.touched && form.controls.name.invalid) {
            <mat-error>Ingresa un nombre válido.</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>WhatsApp</mat-label>
          <input matInput formControlName="whatsApp" maxlength="15" autocomplete="off" />
          <mat-hint>Incluye + y código de país</mat-hint>
          @if (form.controls.whatsApp.touched && form.controls.whatsApp.invalid) {
            <mat-error>Ingresa un número válido con código de país.</mat-error>
          }
        </mat-form-field>
        @if (!user.isActive) {
          <mat-checkbox formControlName="confirm">Confirmar usuario</mat-checkbox>
        } @else {
          <p>Usuario confirmado</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-stroked-button type="button" (click)="undo()" [disabled]="saving || !form.dirty">Deshacer</button>
        <button mat-stroked-button type="button" (click)="close()" [disabled]="saving">Cerrar</button>
        <button mat-flat-button color="primary" type="submit" [disabled]="saving || form.invalid || !form.dirty">Actualizar</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: [`
    mat-dialog-content { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    mat-form-field { width: 100%; }
    mat-dialog-actions { gap: 8px; padding: 16px 24px 24px; }
    @media (max-width: 500px) { mat-dialog-actions { flex-direction: column; align-items: stretch; } mat-dialog-actions button { width: 100%; } }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUserEditDialogComponent {
  readonly form = this.fb.nonNullable.group({
    name: [this.user.name, [Validators.required, Validators.maxLength(150), Validators.pattern(/\S/)]],
    whatsApp: [this.user.whatsApp, [Validators.required, Validators.pattern(/^\+[0-9]{10,14}$/)]],
    confirm: [false],
  });
  saving = false;

  constructor(
    @Inject(MAT_DIALOG_DATA) public user: AdminUser,
    private readonly dialogRef: MatDialogRef<AdminUserEditDialogComponent, boolean>,
    private readonly fb: FormBuilder,
    private readonly service: AdminUsersService,
    private readonly notifications: NotificationService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  close(): void { this.dialogRef.close(false); }

  undo(): void {
    if (this.saving) return;
    this.service.get(this.user.id).subscribe({
      next: user => {
        this.user = user;
        this.form.reset({ name: user.name, whatsApp: user.whatsApp, confirm: false });
        this.cdr.markForCheck();
      },
      error: () => this.notifications.show('Error', 'No fue posible recargar el usuario.', 'error'),
    });
  }

  save(): void {
    if (this.saving || !this.form.dirty || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, whatsApp, confirm } = this.form.getRawValue();
    this.saving = true;
    this.service.update(this.user.id, name.trim(), whatsApp.trim(), confirm)
      .pipe(finalize(() => { this.saving = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
          this.notifications.show('Operación correcta', 'El usuario fue actualizado.', 'success');
        },
        error: error => this.notifications.show('Error',
          error instanceof HttpErrorResponse && error.status === 409
            ? 'El WhatsApp ya pertenece a otro usuario.'
            : 'No fue posible actualizar el usuario.', 'error'),
      });
  }
}
