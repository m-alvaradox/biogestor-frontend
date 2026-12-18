import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Sidebar } from '../sidebar/sidebar';
import { Navbar } from '../navbar/navbar';
import { revalidateRouteOnPermissionChange } from '../../auth/route-permissions';

@Component({
  imports: [RouterOutlet, Sidebar, Navbar],
  selector: 'app-app-layout',
  styleUrl: './app-layout.scss',
  templateUrl: './app-layout.html',
})
export class AppLayout {
  constructor() {
    revalidateRouteOnPermissionChange();
  }
}
