import { Test, TestingModule } from '@nestjs/testing';
import { PlaylistsController } from './playlists.controller';

describe('PlaylistsController', () => {
  let controller: PlaylistsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PlaylistsController],
    })
      // The services and guards this class depends on are stand-ins here:
      // this test only checks that the class itself can be constructed.
      .useMocker(() => ({}))
      .compile();

    controller = module.get<PlaylistsController>(PlaylistsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
