import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { API_URL } from '../../../core/config/api';
import { FacturasLista } from './facturas-lista';

describe('FacturasLista', () => {
  let component: FacturasLista;
  let fixture: ComponentFixture<FacturasLista>;
  let http: HttpTestingController;

  const ruta = `${API_URL}/facturas`;

  const responderResumen = () => {
    http.expectOne(`${API_URL}/dashboard/resumen`).flush({
      exito: true,
      datos: {
        facturacion: {
          total: 20, pagadas: 10, pendientes: 10, anuladas: 0,
          montoPagado: '100.00', montoPendienteBruto: '100.00',
          montoPendienteSinNotasCredito: '100.00', montoPendienteConciliacion: '0.00',
        },
      },
    });
  };

  const consultar = (pagina = 1, total = 0) => {
    const solicitud = http.expectOne((req) => req.url === ruta);
    solicitud.flush({
      exito: true,
      datos: {
        facturas: [],
        paginacion: { pagina, limite: 10, total, totalPaginas: Math.ceil(total / 10) },
      },
    });
    responderResumen();
    return solicitud.request.params;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      imports: [FacturasLista],
    }).compileComponents();

    vi.useFakeTimers();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FacturasLista);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.useRealTimers();
  });

  it('consulta sin fechas cuando no existen filtros de rango', async () => {
    await vi.advanceTimersByTimeAsync(250);
    const params = consultar();
    expect(params.has('fechaDesde')).toBe(false);
    expect(params.has('fechaHasta')).toBe(false);
  });

  it('combina fechas, estado y busqueda, reiniciando la paginacion', async () => {
    component.pagina = 3;
    component.busqueda = 'Paciente';
    component.filtroEstado = 'Pagada';
    component.fechaDesde = '2027-01-01';
    component.fechaHasta = '2027-01-31';
    component.aplicarFiltros();

    await vi.advanceTimersByTimeAsync(250);
    const params = consultar(1, 12);
    expect(params.get('fechaDesde')).toBe('2027-01-01');
    expect(params.get('fechaHasta')).toBe('2027-01-31');
    expect(params.get('estado')).toBe('Pagada');
    expect(params.get('buscar')).toBe('Paciente');
    expect(params.get('pagina')).toBe('1');
    expect(component.totalRegistros()).toBe(12);
    expect(component.resumen()?.total).toBe(20);

    component.cambiarPagina(2);
    await vi.advanceTimersByTimeAsync(250);
    const segunda = consultar(2, 12);
    expect(segunda.get('pagina')).toBe('2');
    expect(segunda.get('fechaDesde')).toBe('2027-01-01');
    expect(segunda.get('fechaHasta')).toBe('2027-01-31');
  });

  it('evita la consulta por un rango invertido o una fecha inexistente', async () => {
    component.fechaDesde = '2027-01-03';
    component.fechaHasta = '2027-01-02';
    component.aplicarFiltros();

    await vi.advanceTimersByTimeAsync(250);
    expect(component.errorRango()).toContain('anterior');
    expect(component.cargando()).toBe(false);
    http.expectNone((req) => req.url === ruta);

    component.fechaDesde = '2027-02-30';
    component.fechaHasta = '';
    component.aplicarFiltros();
    await vi.advanceTimersByTimeAsync(250);
    expect(component.errorRango()).toContain('válidas');
    http.expectNone((req) => req.url === ruta);
  });

  it('acepta un limite independiente y limpia todos los filtros', async () => {
    component.fechaHasta = '2027-01-02';
    component.busqueda = 'Paciente';
    component.filtroEstado = 'Pendiente';
    component.aplicarFiltros();
    await vi.advanceTimersByTimeAsync(250);
    const params = consultar();
    expect(params.has('fechaDesde')).toBe(false);
    expect(params.get('fechaHasta')).toBe('2027-01-02');

    component.limpiarFiltros();
    await vi.advanceTimersByTimeAsync(250);
    const limpio = consultar();
    expect(limpio.has('fechaDesde')).toBe(false);
    expect(limpio.has('fechaHasta')).toBe(false);
    expect(limpio.get('buscar')).toBe('');
    expect(limpio.get('estado')).toBe('todos');
    expect(component.fechaHasta).toBe('');
    expect(component.errorRango()).toBe('');
  });
});
