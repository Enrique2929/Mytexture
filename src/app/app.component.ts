import { Component, CUSTOM_ELEMENTS_SCHEMA, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrl: 'app.component.scss',
  imports: [RouterOutlet],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent implements OnInit {
  showSplash = true;

  constructor(private readonly router: Router) {}

  ngOnInit(): void {
    window.setTimeout(() => {
      void this.router.navigateByUrl('/home', { replaceUrl: true }).finally(() => {
        window.setTimeout(() => { this.showSplash = false; }, 180);
      });
    }, 1150);
  }
}
