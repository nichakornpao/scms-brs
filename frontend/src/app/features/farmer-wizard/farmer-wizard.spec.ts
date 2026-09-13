import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FarmerWizard } from './farmer-wizard';

describe('FarmerWizard', () => {
  let component: FarmerWizard;
  let fixture: ComponentFixture<FarmerWizard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FarmerWizard],
    }).compileComponents();

    fixture = TestBed.createComponent(FarmerWizard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
