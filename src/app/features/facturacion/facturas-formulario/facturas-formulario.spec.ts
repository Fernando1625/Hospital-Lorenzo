import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { FacturaFormulario } from './facturas-formulario';
import { FacturasApiService } from '../../../core/services/facturas-api';

describe('FacturaFormulario', () => {
  let fixture: ComponentFixture<FacturaFormulario>;
  let componente: FacturaFormulario;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FacturaFormulario],

      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),

        {
          provide: FacturasApiService,
          useValue: {
            listarPacientes: () =>
              of({
                pacientes: [],
                pagina: 1,
                hayMas: false,
              }),

            listarImpuestos: () =>
              of([
                {
                  id: 4,
                  nombre: 'IVA de prueba',
                  codigo: '2',
                  codigoPorcentaje: '4',
                  tarifa: '15.0000',
                },
                {
                  id: 5,
                  nombre: 'IVA cero de prueba',
                  codigo: '2',
                  codigoPorcentaje: '0',
                  tarifa: '0.0000',
                },
              ]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FacturaFormulario);
    componente = fixture.componentInstance;

    fixture.detectChanges();

    await fixture.whenStable();
  });

  it('Debe crear el formulario', () => {
    expect(componente).toBeTruthy();
  });

  it('Debe calcular el subtotal sin seleccionar el IVA', () => {
    componente.actualizarConcepto(1, {
      descripcion: 'Servicio de prueba',
      cantidad: 1,
      precioUnitario: 30,
    });

    expect(componente.totales().subtotal).toBe(30);
    expect(componente.totales().importesCompletos).toBe(false);
    expect(componente.totales().valido).toBe(false);
  });

  it('Debe calcular correctamente el IVA y total', () => {
    componente.actualizarConcepto(1, {
      descripcion: 'Servicio de prueba',
      cantidad: 1,
      precioUnitario: 30,
      impuestoId: 4,
    });

    expect(componente.totales().subtotal).toBe(30);
    expect(componente.totales().impuestos).toBe(4.5);
    expect(componente.totales().total).toBe(34.5);
    expect(componente.totales().valido).toBe(true);
  });

  it('Debe recalcular cuando cambia la cantidad', () => {
    componente.actualizarConcepto(1, {
      descripcion: 'Servicio de prueba',
      precioUnitario: 30,
      impuestoId: 4,
    });

    componente.actualizarConcepto(1, {
      cantidad: 2,
    });

    expect(componente.totales().subtotal).toBe(60);
    expect(componente.totales().impuestos).toBe(9);
    expect(componente.totales().total).toBe(69);
  });

  it('Debe aceptar una tarifa del cero por ciento', () => {
    componente.actualizarConcepto(1, {
      descripcion: 'Servicio de prueba',
      cantidad: 1,
      precioUnitario: 30,
      impuestoId: 5,
    });

    expect(componente.totales().impuestos).toBe(0);
    expect(componente.totales().total).toBe(30);
    expect(componente.totales().valido).toBe(true);
  });

  it('Debe rechazar precios negativos', () => {
    componente.actualizarConcepto(1, {
      descripcion: 'Servicio de prueba',
      cantidad: 1,
      precioUnitario: -30,
      impuestoId: 4,
    });

    expect(componente.totales().valido).toBe(false);
  });

  it('Debe actualizar el subtotal al escribir en el formulario', async () => {
    const elemento = fixture.nativeElement as HTMLElement;

    const precio = elemento.querySelector<HTMLInputElement>('.input-precio')!;

    precio.value = '30';
    precio.dispatchEvent(new Event('input'));

    await fixture.whenStable();

    fixture.detectChanges();

    expect(componente.totales().subtotal).toBe(30);
  });
});
