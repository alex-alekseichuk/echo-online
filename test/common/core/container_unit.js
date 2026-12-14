'use strict';

const {hasMethods} = require('../../utils');
const {createContainer} = require('../../../common/core/container');

describe('Context module', () => {
  describe('context instance', () => {
    let container;
    beforeAll(() => {
      container = createContainer();
    });

    it('should have methods: clone, addRef, inject, register', () => {
      hasMethods(container, ['clone', 'addRef', 'inject', 'register']);
    });

    describe('cloned context', () => {
      let clonedContainer;
      beforeAll(() => {
        container.a = 'a1';
        container.b = 'b1';
        clonedContainer = container.clone({b: 'b2', c: 'c2'});
      });
      it('should have properties of parent context', () => {
        clonedContainer.d = 'd21';
        expect(clonedContainer.a).toBe('a1');
        expect(clonedContainer.b).toBe('b2');
        expect(clonedContainer.c).toBe('c2');
        expect(container.b).toBe('b1');
      });
    });

    describe('addProxy method', () => {
      it('should update implementation on second add call', () => {
        container.addProxy('interface', {f: () => 'impl1'});
        const instance = container.interface;
        expect(instance.f()).toBe('impl1');
        container.addRef('interface', {f: () => 'impl2'});
        expect(instance.f()).toBe('impl2');
      });
    });

    describe('addRef method', () => {
      it('should not update implementation of direct dependency', () => {
        container.interface = {f: () => 'impl1'};
        const instance = container.interface;
        expect(instance.f()).toBe('impl1');
        container.addRef('interface', {f: () => 'impl2'});
        expect(instance.f()).toBe('impl1');
      });
      it('should not update parent context', () => {
        container.addRef('cloned1', {f: 'cloned1'});
        const clonedContext = container.clone();
        clonedContext.addRef('cloned1', {f: 'cloned2'});
        expect(container.cloned1.f).toBe('cloned1');
        expect(clonedContext.cloned1.f).toBe('cloned2');
      });
    });

    describe('load method', () => {
      beforeAll(() => {
        container.a = 'a1';
      });

      it('should load dependency into the context', () => {
        const factory = function sync1(a, b) {
          return {
            f: () => a + b
          };
        };
        const self = container.register(factory, {b: 'load'});
        expect(self).toBe(container);
        expect('sync1' in container).toBe(true);
        expect(container.sync1.f()).toBe('a1load');
      });

      it('should load a set of dependencies into the context', () => {
        const factory = function sync1(a, b) {
          const main = {f11: () => 'f11'};
          main.__components = {main, second: {f12: () => 'f12'}};
          return main;
        };
        const self = container.register(factory, {b: 'load'});
        expect(self).toBe(container);
        expect('main' in container).toBe(true);
        expect(container.main.f11()).toBe('f11');
        expect('second' in container).toBe(true);
        expect(container.second.f12()).toBe('f12');
      });

      it('should load promise dependency into the context', async () => {
        const factoryP = async function asyncP(a, b) {
          return {
            f: () => a + b
          };
        };
        const selfP = await container.register(factoryP, {b: 'load'});
        expect(selfP).toBe(container);
        expect('asyncP' in container).toBe(true);
        expect(typeof container.asyncP.f).toBe('function');
        expect(container.asyncP.f()).toBe('a1load');
      });

      it('should load promise a set of dependencies into the context', async () => {
        const factoryP = async function asyncP(a, b) {
          const main = {f21: () => 'f21'};
          main.__components = {main, second: {f22: () => 'f22'}};
          return main;
        };
        const selfP = await container.register(factoryP, {b: 'load'});
        expect(selfP).toBe(container);
        expect('main' in container).toBe(true);
        expect(typeof container.main.f21).toBe('function');
        expect(container.main.f21()).toBe('f21');
        expect('second' in container).toBe(true);
        expect(typeof container.second.f22).toBe('function');
        expect(container.second.f22()).toBe('f22');
      });

      it('should load async dependency into the context', async () => {
        const asyncFactory = async function async1(a, b) {
          return {
            f: () => a + b
          };
        };
        const self = await container.register(asyncFactory, {b: 'load'});
        expect(self).toBe(container);
        expect('async1' in container).toBe(true);
        expect(container.async1.f()).toBe('a1load');
      });

      it('should load async a set of dependencies into the context', async () => {
        const asyncFactory = async function async1(a, b) {
          const main = {f31: () => 'f31'};
          main.__components = {main, second: {f32: () => 'f32'}};
          return main;
        };
        const self = await container.register(asyncFactory, {b: 'load'});
        expect(self).toBe(container);
        expect('main' in container).toBe(true);
        expect(container.main.f31()).toBe('f31');
        expect('second' in container).toBe(true);
        expect(container.second.f32()).toBe('f32');
      });
    });
  });

  // ---------------------------------------------------------------------------
  // P0 — critical defects (fixed). These tests encode the expected behavior
  // and are expected to PASS.
  // ---------------------------------------------------------------------------
  describe('P0 — critical defects', () => {
    it('P0: proxy reference must not break `this` binding of the original object', () => {
      const c = createContainer();
      const original = {
        n: 0,
        inc() {
          this.n += 1;
          return this.n;
        },
      };
      c.addProxy('counter', original);
      const proxied = c.counter;
      proxied.inc();
      expect(proxied.n).toBe(1);
      // Mutations through the proxy must land on the original object.
      expect(original.n).toBe(1);
    });

    it('P0: default parameter values must not swallow subsequent parameters (class)', () => {
      const c = createContainer();
      c.addDirectly('x', 10);
      c.addDirectly('z', 30);

      class WithDefault {
        constructor(x, y = 1, z) {
          this.x = x;
          this.y = y;
          this.z = z;
        }
      }

      expect(() => c.register(WithDefault)).not.toThrow();
      // naming: 'none' (default) stores the class under its raw name.
      expect(c.WithDefault).toBeInstanceOf(WithDefault);
      // `z` is declared after a defaulted parameter — it must not be dropped by arg parsing.
      expect(c.WithDefault.z).toBe(30);
    });

    it('P0: default parameter values must not swallow subsequent parameters (function)', () => {
      const c = createContainer();
      c.addDirectly('a', 1);
      c.addDirectly('cc', 9);
      const f = (a, b = 1, cc) => a + cc;
      expect(c.inject(f)).toBe(10);
    });

    it('P0: class without an explicit constructor must be registrable', () => {
      const c = createContainer();
      class NoArgs {}
      expect(() => c.register(NoArgs)).not.toThrow();
      // naming: 'none' (default) stores the class under its raw name.
      expect(c.NoArgs).toBeInstanceOf(NoArgs);
    });

    it('P0: registerAs must honor the explicit name argument', () => {
      const c = createContainer();
      const ref = {v: 1};
      c.registerAs(ref, 'secondArgAsName', 'explicitName');
      // The explicitly passed name must win over the string second argument.
      expect(c.explicitName).toBe(ref);
      expect('secondArgAsName' in c).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // P1 — reliability defects (fixed). These tests encode the expected behavior
  // and are expected to PASS.
  // ---------------------------------------------------------------------------
  describe('P1 — reliability defects', () => {
    it('P1: "__proto__" must not be usable to re-point the container prototype', () => {
      const c = createContainer();
      try {
        c.addRef('__proto__', {hacked: true});
      } catch {
        // a fixed implementation may reject the name outright
      }
      expect(Object.getPrototypeOf(c)).toBe(Object.prototype);
      expect('hacked' in c).toBe(false);
    });

    it('P1: naming option must be applied on lookup as well as on add', () => {
      const c = createContainer({naming: 'camel', strict: false});
      // stored under the camelCased name "userService"
      c.addDirectly('user_service', {ok: 1});
      const factory = function (user_service) {
        return user_service;
      };
      expect(c.inject(factory)).toEqual({ok: 1});
    });

    it('P1: registering an unnamed value in strict mode must fail loudly', () => {
      const c = createContainer(); // strict: true
      expect(() => c.register({v: 1})).toThrow();
    });

    it('P1: registering an anonymous unnamed factory in strict mode must fail loudly', () => {
      const c = createContainer(); // strict: true
      expect(() => c.register(function () {
        return {v: 1};
      })).toThrow();
    });

    it('P1: addProxy over an existing direct ref must yield a swappable proxy', () => {
      const c = createContainer();
      c.addDirectly('svc', {f: () => 'impl1'});
      c.addProxy('svc', {f: () => 'impl2'});
      const instance = c.svc;
      c.addRef('svc', {f: () => 'impl3'});
      // Runtime exchange must keep working even though the ref was replaced.
      expect(instance.f()).toBe('impl3');
    });

    it('P1: container method names must not shadow dependency lookups', () => {
      const c = createContainer(); // strict: true
      const factory = function (inject) {
        return inject;
      };
      // "inject" is not a registered dependency, so strict mode must throw —
      // it must not silently hand out the container's own inject() method.
      expect(() => c.inject(factory)).toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // P2 — robustness gaps (fixed). These tests encode the expected behavior
  // and are expected to PASS.
  // ---------------------------------------------------------------------------
  describe('P2 — robustness gaps', () => {
    it('P2: container must support removing registered references', () => {
      const c = createContainer();
      c.addDirectly('tmp', {v: 1});
      expect(typeof c.remove).toBe('function');
      c.remove('tmp');
      expect('tmp' in c).toBe(false);
    });

    it('P2: addProxy(name, null) must store null, not a proxy object', () => {
      const c = createContainer();
      c.addProxy('nul', null);
      expect(c.nul).toBeNull();
    });
  });
});
