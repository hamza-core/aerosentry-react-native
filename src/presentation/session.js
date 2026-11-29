import { ApiAuthRepository } from '../data/apiAuthRepository';
import { ApiCameraRepository } from '../data/apiCameraRepository';
import { ApiGuardRepository } from '../data/apiGuardRepository';
import { ApiIncidentRepository } from '../data/apiIncidentRepository';
import { ApiPerimeterRepository } from '../data/apiPerimeterRepository';
import { ApiPersonRepository } from '../data/apiPersonRepository';
import { ApiPropertyRepository } from '../data/apiPropertyRepository';
import { ApiResponseRepository } from '../data/apiResponseRepository';
import { LocalDroneRepository } from '../data/localDroneRepository';
import { AuthService } from '../domain/auth';
import { CameraService } from '../domain/camera';
import { DroneService } from '../domain/drone';
import { GuardService } from '../domain/guard';
import { IncidentService } from '../domain/incident';
import { PerimeterService } from '../domain/perimeter';
import { PersonService } from '../domain/person';
import { PropertyService } from '../domain/property';
import { ResponseService } from '../domain/setup';

// The ONE place that decides where data comes from (the same job as AppContainer.swift in the iOS app).
export const services = {
  auth: new AuthService(new ApiAuthRepository()),
  properties: new PropertyService(new ApiPropertyRepository()),
  guards: new GuardService(new ApiGuardRepository()),
  cameras: new CameraService(new ApiCameraRepository()),
  perimeter: new PerimeterService(new ApiPerimeterRepository()),
  incidents: new IncidentService(new ApiIncidentRepository()),
  response: new ResponseService(new ApiResponseRepository()),
  people: new PersonService(new ApiPersonRepository()),
  drones: new DroneService(new LocalDroneRepository()),
};

// Who is signed in and which property they are working on. A plain object, no state library:
// a screen that changes it calls Session.refresh() and the root screen redraws itself with useState.
export const Session = {
  user: null,
  property: null,
  notice: null, // shown on the sign-in screen, for example "Your session ended"
  welcome: null, // 'loginSuccessful' or 'accountCreated': the success screen shown after signing in
  refresh: () => {}, // set by the root screen
  setAppearance: () => {}, // set by App

  async signIn(email, password, role) {
    await this.start(await services.auth.signIn(email, password, role));
    this.welcome = 'loginSuccessful';
  },

  async createAccount(name, email, password, confirmPassword, phone) {
    await this.start(await services.auth.createAccount(name, email, password, confirmPassword, phone));
    this.welcome = 'accountCreated';
  },

  // Look up the property before showing any screen after sign in.
  async start(user) {
    try {
      this.property = await services.properties.currentProperty(user);
    } catch (e) {
      await services.auth.signOut(); // do not stay signed in half-way
      throw e;
    }
    this.user = user;
    this.notice = null;
  },

  async registerProperty(name, address, latitude, longitude, note) {
    this.property = await services.properties.register(name, address, latitude, longitude, this.user, note);
    return this.property;
  },

  async signOut(notice = null) {
    await services.auth.signOut(); // removes the login token
    this.user = null;
    this.property = null;
    this.welcome = null;
    this.notice = notice;
  },
};
