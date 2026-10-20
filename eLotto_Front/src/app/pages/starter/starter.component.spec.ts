import { ChangeDetectorRef, signal } from '@angular/core';
import { fakeAsync, tick } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { StarterComponent } from './starter.component';

describe('StarterComponent', () => {
  it('ofrece agregar saldo al generar o consultar si no alcanza para un boleto', async () => {
    const service = jasmine.createSpyObj('UserLotteryService', ['preReserveRandom', 'queryManual']);
    const notifications = jasmine.createSpyObj('NotificationService', ['show', 'confirm']);
    const router = jasmine.createSpyObj('Router', ['navigate']);
    const component = new StarterComponent(
      new FormBuilder(),
      service,
      { balance: signal(0.29), walletLoaded: signal(true) } as never,
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      notifications,
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      router
    );
    component.lottery = { ventaDisponible: true, precioBoleto: 0.30 } as never;

    notifications.confirm.and.resolveTo(false);
    await component.generateRandom();
    expect(notifications.confirm).toHaveBeenCalledOnceWith(
      'Saldo insuficiente',
      'Tu saldo no alcanza para comprar un boleto. Agrega saldo para continuar.',
      'Agregar saldo',
      'Cerrar'
    );
    expect(router.navigate).not.toHaveBeenCalled();
    expect(service.preReserveRandom).not.toHaveBeenCalled();

    notifications.confirm.and.resolveTo(true);
    router.navigate.and.resolveTo(true);
    await component.queryManual();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/starter/wallet']);
    expect(service.queryManual).not.toHaveBeenCalled();
  });

  it('invita a agregar saldo cuando falta para un boleto, incluso con saldo positivo', () => {
    const balance = signal(0);
    const walletLoaded = signal(true);
    const component = new StarterComponent(
      new FormBuilder(),
      jasmine.createSpyObj('UserLotteryService', ['getCurrent']),
      { balance, walletLoaded } as never,
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      jasmine.createSpyObj('NotificationService', ['show']),
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );
    component.lottery = { precioBoleto: 0.30 } as never;

    expect(component.needsBalanceForTicket).toBeTrue();
    balance.set(0.29);
    expect(component.needsBalanceForTicket).toBeTrue();
    balance.set(0.30);
    expect(component.needsBalanceForTicket).toBeFalse();
  });

  it('muestra los boletos que alcanza el saldo y limita a 5,000 la cantidad inicial', async () => {
    const service = jasmine.createSpyObj('UserLotteryService', ['getCurrent']);
    service.getCurrent.and.returnValue(of({
      ventaDisponible: true,
      cantidadBoletos: 10_000,
      boletosVendidos: 0,
      segundosParaInicio: 3600,
      segundosParaCierreVentas: 1800,
      precioBoleto: 0.30,
      precioPorMil: 0.25,
    }));
    const wallet = {
      balance: signal(1550),
      walletLoaded: signal(true),
      balanceRefreshed$: new Subject<void>(),
      formatAmount: (amount: number) => `$${amount.toFixed(2)}`,
    };
    const component = new StarterComponent(
      new FormBuilder(), service, wallet as never,
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      jasmine.createSpyObj('NotificationService', ['show']),
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );

    component.ngOnInit();
    await Promise.resolve();

    expect(component.affordableTicketCount).toBe(6200);
    expect(component.randomForm.controls.cantidad.value).toBe(5000);
    component.ngOnDestroy();
  });

  it('trunca los centavos al recibir el saldo después del sorteo', async () => {
    const service = jasmine.createSpyObj('UserLotteryService', ['getCurrent']);
    service.getCurrent.and.returnValue(of({
      ventaDisponible: true,
      cantidadBoletos: 10_000,
      boletosVendidos: 0,
      segundosParaInicio: 3600,
      segundosParaCierreVentas: 1800,
      precioBoleto: 0.30,
      precioPorMil: 0.25,
    }));
    const wallet = {
      balance: signal(0),
      walletLoaded: signal(false),
      balanceRefreshed$: new Subject<void>(),
    };
    const component = new StarterComponent(
      new FormBuilder(), service, wallet as never,
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      jasmine.createSpyObj('NotificationService', ['show']),
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );

    component.ngOnInit();
    await Promise.resolve();
    wallet.balance.set(10.39);
    wallet.walletLoaded.set(true);
    wallet.balanceRefreshed$.next();

    expect(component.affordableTicketCount).toBe(34);
    expect(component.randomForm.controls.cantidad.value).toBe(34);
    component.ngOnDestroy();
  });

  it('impide generar, consultar y comprar boletos aunque la venta siga marcada como disponible', async () => {
    const service = jasmine.createSpyObj('UserLotteryService', ['preReserveRandom', 'queryManual', 'purchase']);
    const notifications = jasmine.createSpyObj('NotificationService', ['show']);
    const component = new StarterComponent(
      new FormBuilder(),
      service,
      jasmine.createSpyObj('WalletService', ['getWallet']),
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      notifications,
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );
    component.lottery = {
      ventaDisponible: true,
      cantidadBoletos: 100,
      boletosVendidos: 100
    } as never;

    await component.generateRandom();
    await component.queryManual();
    await component.purchaseSelectedTickets();

    expect(service.preReserveRandom).not.toHaveBeenCalled();
    expect(service.queryManual).not.toHaveBeenCalled();
    expect(service.purchase).not.toHaveBeenCalled();
    expect(notifications.show).toHaveBeenCalledTimes(3);
    expect(notifications.show).toHaveBeenCalledWith(
      'Boletos agotados',
      'Se vendió el 100% de los boletos de este sorteo.',
      'info'
    );
  });

  it('extiende 30 segundos la lectura y restaura el intervalo tras cambiar la imagen', fakeAsync(() => {
    const service = jasmine.createSpyObj('UserLotteryService', ['imageUrl']);
    service.imageUrl.and.callFake((path: string) => path);
    const component = new StarterComponent(
      new FormBuilder(),
      service,
      jasmine.createSpyObj('WalletService', ['getWallet']),
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      jasmine.createSpyObj('NotificationService', ['show']),
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );
    component.lottery = {
      imagen1: '/primera.webp',
      imagen2: '/segunda.webp',
      imagen3: '/tercera.webp'
    } as never;

    component.nextImage();
    tick(5000);
    component.extendCarouselReadingTime();
    tick(39_999);
    expect(component.carouselIndex).toBe(1);
    tick(1);
    expect(component.carouselIndex).toBe(2);
    tick(9999);
    expect(component.carouselIndex).toBe(2);
    tick(1);
    expect(component.carouselIndex).toBe(0);
    component.ngOnDestroy();
  }));

  it('restaura el intervalo normal al cambiar manualmente de imagen', fakeAsync(() => {
    const service = jasmine.createSpyObj('UserLotteryService', ['imageUrl']);
    service.imageUrl.and.callFake((path: string) => path);
    const component = new StarterComponent(
      new FormBuilder(),
      service,
      jasmine.createSpyObj('WalletService', ['getWallet']),
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      jasmine.createSpyObj('NotificationService', ['show']),
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );
    component.lottery = {
      imagen1: '/primera.webp',
      imagen2: '/segunda.webp',
      imagen3: '/tercera.webp'
    } as never;

    component.nextImage();
    component.extendCarouselReadingTime();
    tick(5000);
    component.selectImage(2);
    tick(9999);
    expect(component.carouselIndex).toBe(2);
    tick(1);
    expect(component.carouselIndex).toBe(0);
    component.ngOnDestroy();
  }));

  it('relaciona el enlace con la imagen visible aunque falte la segunda imagen', () => {
    const service = jasmine.createSpyObj('UserLotteryService', ['imageUrl']);
    service.imageUrl.and.callFake((path: string) => path);
    const component = new StarterComponent(
      new FormBuilder(),
      service,
      jasmine.createSpyObj('WalletService', ['getWallet']),
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      jasmine.createSpyObj('NotificationService', ['show']),
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );

    component.lottery = {
      imagen1: '/principal.webp',
      imagen2: null,
      imagen3: '/referidos.webp',
      imagen3Tema: 'referidos'
    } as never;
    expect(component.images).toEqual(['/principal.webp', '/referidos.webp']);
    expect(component.carouselAction).toBeNull();

    component.carouselIndex = 1;
    expect(component.carouselAction).toEqual({ label: 'Invitar amigos', path: '/starter/invitar-amigo' });

    component.lottery = {
      imagen1: '/principal.webp',
      imagen2: '/rascaditos.webp',
      imagen3: null,
      imagen2Tema: 'rascaditos'
    } as never;
    expect(component.carouselAction).toEqual({
      label: 'Cómo funcionan',
      path: '/starter/preguntas-frecuentes',
      fragment: 'rascaditos'
    });
  });

  it('notifica el límite de 5,000 boletos en Probar suerte', async () => {
    const service = jasmine.createSpyObj('UserLotteryService', ['preReserveRandom']);
    const notifications = jasmine.createSpyObj('NotificationService', ['show']);
    const component = new StarterComponent(
      new FormBuilder(),
      service,
      { balance: signal(1000), walletLoaded: signal(true) } as never,
      jasmine.createSpyObj('LoadingService', ['show', 'hide']),
      { roleName: 'User' } as never,
      notifications,
      jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']),
      jasmine.createSpyObj('Router', ['navigate'])
    );

    component.lottery = { ventaDisponible: true, precioBoleto: 0.30 } as never;
    component.randomForm.controls.cantidad.setValue(5000);
    expect(component.randomForm.valid).toBeTrue();
    component.randomForm.controls.cantidad.setValue(5001);

    await component.generateRandom();

    expect(notifications.show).toHaveBeenCalledOnceWith(
      'Límite de boletos',
      'Puedes generar un máximo de 5,000 boletos por operación.',
      'warning'
    );
    expect(service.preReserveRandom).not.toHaveBeenCalled();
  });
});
