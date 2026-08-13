import greenfoot.*;
public class Wall extends Actor {
    public void act() {
        Wall wal1 = new Wall();
    }    

    public Wall() {
        GreenfootImage image = getImage();
        image.scale(90, 90);
        setImage(image);
    }
}
