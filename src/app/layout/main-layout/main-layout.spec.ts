import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { MainLayout } from './main-layout';

@Component({
  standalone: true,
  template: '',
})
class LoginPrueba {}

describe('MainLayout', () => {
  let fixture: ComponentFixture<MainLayout>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MainLayout],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'login',
            component: LoginPrueba,
          },
        ]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MainLayout);
    fixture.detectChanges();

    await fixture.whenStable();
  });

  it('Debe crear el componente correctamente', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('Debe redirigir al login cuando no existe una sesion activa', () => {
    const router = TestBed.inject(Router);

    expect(router.url).toBe('/login');
  });
});
