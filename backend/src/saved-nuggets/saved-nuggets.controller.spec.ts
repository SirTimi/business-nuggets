import { Test, TestingModule } from '@nestjs/testing';
import { SavedNuggetsController } from './saved-nuggets.controller';

describe('SavedNuggetsController', () => {
  let controller: SavedNuggetsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SavedNuggetsController],
    })
      // The services and guards this class depends on are stand-ins here:
      // this test only checks that the class itself can be constructed.
      .useMocker(() => ({}))
      .compile();

    controller = module.get<SavedNuggetsController>(SavedNuggetsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
