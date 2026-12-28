{
  description = "ThinaticSystem.com reproducible JavaScript development shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = {self, nixpkgs}: let
    systems = ["x86_64-linux"];
    forEachSystem = nixpkgs.lib.genAttrs systems;
  in {
    devShells = forEachSystem (system: let
      pkgs = import nixpkgs {inherit system;};
      node = pkgs.nodejs_26;
      nodeVersion = nixpkgs.lib.removeSuffix "\n" (builtins.readFile ./.node-version);
      # Keep tools that spawn bare pnpm on the same Corepack integrity-checked pin.
      pnpm = pkgs.writeShellScriptBin "pnpm" ''
        exec ${pkgs.corepack}/bin/corepack pnpm "$@"
      '';
    in {
      default = assert node.version == nodeVersion; pkgs.mkShell {
        packages = [node pkgs.corepack pnpm];
      };
    });
  };
}
